'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Database,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  downloadArenaBackupFile,
  importArenaDatabaseJson,
} from '@/lib/db/backup';
import { resetDemoData } from '@/lib/db/demoSeed';
import {
  AI_PROVIDER_PRESETS,
  DEFAULT_GEMINI_MODEL,
} from '@/lib/settings/aiProviders';
import {
  CURATED_GEMINI_FALLBACK_MODELS,
  discoverProviderModels,
  testProviderModel,
  type DiscoveredModel,
  type ModelTestResult,
} from '@/lib/ai/modelDiscovery';
import { ModelSelectorCombobox } from '@/components/layout/ModelSelectorCombobox';
import { isSupabaseConfigured } from '@/lib/cloud/supabaseClient';
import {
  getCurrentCloudUser,
  sendMagicLink,
  signInWithPassword,
  signOutCloud,
  signUpWithPassword,
  syncAllWithSupabase,
} from '@/lib/cloud/syncEngine';
import { soundEngine } from '@/lib/audio/soundEngine';
import { createId } from '@/lib/utils/id';
import type {
  AiProviderKind,
  AiProviderProfile,
  AiProviderStore,
  ByokSettings,
} from '@/types/arena';

interface ApiKeySettingsModalProps {
  isOpen: boolean;
  defaultTab: 'api' | 'backup' | 'cloud';
  settings: ByokSettings;
  providerStore: AiProviderStore;
  onSave: (next: ByokSettings) => void;
  onSaveProviderStore: (next: AiProviderStore) => void;
  onClose: () => void;
}

export function ApiKeySettingsModal({
  isOpen,
  defaultTab,
  settings,
  providerStore,
  onSave,
  onSaveProviderStore,
  onClose,
}: ApiKeySettingsModalProps) {
  const [activeTab, setActiveTab] = useState<'api' | 'backup' | 'cloud'>(
    defaultTab
  );
  const [localStore, setLocalStore] = useState<AiProviderStore>(providerStore);
  const [editingId, setEditingId] = useState<string>(
    providerStore.activeProfileId
  );
  const [showKey, setShowKey] = useState(false);

  const [importStrategy, setImportStrategy] = useState<'replace' | 'merge'>(
    'replace'
  );
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const supabaseReady = isSupabaseConfigured();
  const [cloudEmail, setCloudEmail] = useState('');
  const [cloudPassword, setCloudPassword] = useState('');
  const [connectedUserEmail, setConnectedUserEmail] = useState<string | null>(
    null
  );
  const [connectedUserId, setConnectedUserId] = useState<string | null>(null);

  const [discoveredModels, setDiscoveredModels] = useState<DiscoveredModel[]>(
    CURATED_GEMINI_FALLBACK_MODELS
  );
  const [isDiscoveringModels, setIsDiscoveringModels] = useState(false);
  const [discoveryNote, setDiscoveryNote] = useState<string | null>(null);
  const [migrationToast, setMigrationToast] = useState<string | null>(null);
  const [isTestingModel, setIsTestingModel] = useState(false);
  const [modelTestResult, setModelTestResult] =
    useState<ModelTestResult | null>(null);
  const discoveryAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(defaultTab);
      setLocalStore(providerStore);
      setEditingId(providerStore.activeProfileId);
      setStatusMessage(null);
      setMigrationToast(null);
      setModelTestResult(null);
      setDiscoveryNote(null);
      if (supabaseReady) {
        void getCurrentCloudUser().then((user) => {
          setConnectedUserEmail(user?.email ?? null);
          setConnectedUserId(user?.id ?? null);
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, defaultTab]);

  const editingProfile =
    localStore.profiles.find((p) => p.id === editingId) ??
    localStore.profiles[0];

  const runModelDiscovery = useCallback(
    async (profileSnapshot: AiProviderProfile, forceRefresh = false) => {
      discoveryAbortRef.current?.abort();
      const controller = new AbortController();
      discoveryAbortRef.current = controller;
      setIsDiscoveringModels(true);
      setDiscoveryNote(null);

      try {
        const res = await discoverProviderModels(profileSnapshot, {
          forceRefresh,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;

        setDiscoveredModels(res.models);
        setDiscoveryNote(res.errorMessage ?? null);

        // Auto-migrate model cũ nếu không còn nằm trong danh sách khả dụng thực tế
        if (!res.fallbackUsed && res.models.length > 0) {
          const currentClean = profileSnapshot.model.trim().replace(/^models\//, '');
          const existsInPool = res.models.some((m) => m.id === currentClean);
          if (!existsInPool) {
            const recommended = res.models[0].id;
            setLocalStore((prev) => {
              const nextStore: AiProviderStore = {
                ...prev,
                profiles: prev.profiles.map((p) =>
                  p.id === profileSnapshot.id ? { ...p, model: recommended } : p
                ),
              };
              onSaveProviderStore(nextStore);
              return nextStore;
            });
            setMigrationToast(
              `Model cũ "${currentClean || 'trống'}" không còn khả dụng — đã tự động chuyển sang "${recommended}".`
            );
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      } finally {
        if (!controller.signal.aborted) {
          setIsDiscoveringModels(false);
        }
      }
    },
    [onSaveProviderStore]
  );

  // Tự động quét danh sách model (debounce 600ms) khi mở tab API hoặc đổi Key/Provider
  useEffect(() => {
    if (!isOpen || activeTab !== 'api') return;
    const snapshot = editingProfile;
    const timer = window.setTimeout(() => {
      void runModelDiscovery(snapshot, false);
    }, 600);
    return () => {
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isOpen,
    activeTab,
    editingProfile.id,
    editingProfile.kind,
    editingProfile.apiKey,
    editingProfile.baseUrl,
  ]);

  if (!isOpen) return null;

  const updateEditingProfile = (patch: Partial<AiProviderProfile>) => {
    setLocalStore((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) =>
        p.id === editingProfile.id ? { ...p, ...patch } : p
      ),
    }));
  };

  const applyPreset = (presetId: string) => {
    const preset = AI_PROVIDER_PRESETS.find((pr) => pr.id === presetId);
    if (!preset) return;
    soundEngine.playClick();
    updateEditingProfile({
      label: preset.label,
      kind: preset.kind,
      baseUrl: preset.baseUrl || undefined,
      model: preset.defaultModel,
      supportsVision: preset.supportsVision,
    });
  };

  const handleAddBackupProfile = () => {
    soundEngine.playClick();
    const newId = createId('prov');
    const newProfile: AiProviderProfile = {
      id: newId,
      label: `API Dự Phòng #${localStore.profiles.length + 1}`,
      kind: 'openai_compatible',
      apiKey: '',
      baseUrl: 'https://openrouter.ai/api/v1',
      model: 'google/gemini-3.5-flash-lite',
      supportsVision: true,
    };
    setLocalStore((prev) => ({
      activeProfileId: newId,
      profiles: [...prev.profiles, newProfile],
    }));
    setEditingId(newId);
    setStatusMessage(null);
  };

  const handleDeleteProfile = (id: string) => {
    if (localStore.profiles.length <= 1) return;
    soundEngine.playClick();
    const remaining = localStore.profiles.filter((p) => p.id !== id);
    const nextActive =
      localStore.activeProfileId === id
        ? remaining[0].id
        : localStore.activeProfileId;
    const nextStore = {
      activeProfileId: nextActive,
      profiles: remaining,
    };
    setLocalStore(nextStore);
    setEditingId(nextActive);
    onSaveProviderStore(nextStore);
    setStatusMessage({
      type: 'success',
      text: 'Đã xóa hồ sơ API khỏi Key Pool.',
    });
  };

  const handleSavePool = (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.playClick();
    const cleaned: AiProviderStore = {
      activeProfileId: editingProfile.id,
      profiles: localStore.profiles.map((p) => ({
        ...p,
        label: p.label.trim() || 'API Profile',
        apiKey: p.apiKey.trim(),
        baseUrl: p.baseUrl?.trim() || undefined,
        model: p.model.trim().replace(/^models\//, '') || DEFAULT_GEMINI_MODEL,
      })),
    };
    onSaveProviderStore(cleaned);
    if (editingProfile.kind === 'gemini_native') {
      onSave({
        apiKey: editingProfile.apiKey.trim(),
        defaultModel:
          editingProfile.model.trim().replace(/^models\//, '') ||
          DEFAULT_GEMINI_MODEL,
        highDifficultyModel: settings.highDifficultyModel,
      });
    }
    setStatusMessage({
      type: 'success',
      text: editingProfile.apiKey.trim()
        ? `Đã kích hoạt "${editingProfile.label}" (${editingProfile.model}) vào thiết bị cục bộ.`
        : 'Đã lưu cấu hình — Chuyển sang Demo Mode Offline khi chưa có API Key.',
    });
  };

  const handleClearKey = () => {
    soundEngine.playClick();
    const nextStore: AiProviderStore = {
      ...localStore,
      profiles: localStore.profiles.map((p) =>
        p.id === editingProfile.id ? { ...p, apiKey: '' } : p
      ),
    };
    setLocalStore(nextStore);
    onSaveProviderStore(nextStore);
    setStatusMessage({
      type: 'success',
      text: 'Đã xóa API Key của hồ sơ đang chọn.',
    });
  };

  const handleExport = async () => {
    setBusy(true);
    setStatusMessage(null);
    try {
      const payload = await downloadArenaBackupFile();
      soundEngine.playPowerUp();
      setStatusMessage({
        type: 'success',
        text: `Đã xuất bản sao lưu JSON: ${payload.documents.length} tài liệu, ${payload.topics.length} chương, ${payload.questions.length} câu hỏi.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Lỗi khi xuất tệp JSON.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatusMessage(null);
    try {
      const text = await file.text();
      const summary = await importArenaDatabaseJson(text, importStrategy);
      soundEngine.playCorrect(2);
      setStatusMessage({
        type: 'success',
        text: `Khôi phục thành công (${importStrategy === 'replace' ? 'Ghi đè' : 'Gộp'}): ${summary.documentsCount} tài liệu, ${summary.topicsCount} chương, ${summary.questionsCount} câu hỏi.`,
      });
    } catch (err) {
      soundEngine.playWrong();
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Lỗi khi nhập tệp JSON.',
      });
    } finally {
      setBusy(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleResetDemo = async () => {
    setBusy(true);
    setStatusMessage(null);
    try {
      await resetDemoData();
      soundEngine.playPowerUp();
      setStatusMessage({
        type: 'success',
        text: 'Đã khôi phục nguyên bản Bộ đề Demo Vật Lý & Giải Tích (24 câu hỏi chuẩn KaTeX).',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Không thể khôi phục bộ đề Demo.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Cấu hình Cổng AI đa nhà cung cấp, Cloud Sync và Sao lưu dữ liệu"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-arena-border bg-arena-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-arena-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-arena-electric/15 text-arena-electric">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Cài Đặt Cổng AI, Cloud Sync &amp; Sao Lưu
              </h2>
              <p className="text-xs text-slate-400">
                API Key chỉ lưu cục bộ (localStorage) · Hỗ trợ Gemini &amp; OpenAI-Compatible
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cài đặt"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-arena-elevated hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex overflow-x-auto border-b border-arena-border px-5 pt-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('api');
              setStatusMessage(null);
            }}
            className={`mr-4 shrink-0 border-b-2 pb-2.5 text-xs font-bold transition-colors sm:text-sm ${
              activeTab === 'api'
                ? 'border-arena-electric text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Cổng AI &amp; Key Pool ({localStore.profiles.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('cloud');
              setStatusMessage(null);
            }}
            className={`mr-4 shrink-0 border-b-2 pb-2.5 text-xs font-bold transition-colors sm:text-sm ${
              activeTab === 'cloud'
                ? 'border-sky-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Đồng bộ Cloud
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('backup');
              setStatusMessage(null);
            }}
            className={`shrink-0 border-b-2 pb-2.5 text-xs font-bold transition-colors sm:text-sm ${
              activeTab === 'backup'
                ? 'border-arena-emerald text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Sao lưu (.json)
          </button>
        </div>

        <div className="p-5">
          {activeTab === 'api' ? (
            <form onSubmit={handleSavePool} className="space-y-4">
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs leading-relaxed text-emerald-200">
                <div className="mb-1 flex items-center gap-1.5 font-semibold text-emerald-300">
                  <ShieldCheck className="h-4 w-4" />
                  Bảo mật cục bộ &amp; Key Pool chống đứt quãng
                </div>
                Lưu nhiều API Key (Gemini Native, OpenAI, OpenRouter, Groq,
                DeepSeek, Ollama). Khi 1 Key hết token, bạn đổi sang Key dự
                phòng chỉ với 1 chạm mà không mất trang PDF đang xử lý.
              </div>

              {/* Key Pool Pills */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-300">
                    Danh sách API Profile (bấm để chọn &amp; chỉnh):
                  </span>
                  <button
                    type="button"
                    onClick={handleAddBackupProfile}
                    data-testid="add-provider-profile-btn"
                    className="inline-flex items-center gap-1 rounded-lg border border-arena-electric/45 bg-arena-electric/15 px-2.5 py-1 text-xs font-bold text-sky-200 hover:bg-arena-electric/25"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Thêm API dự phòng
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {localStore.profiles.map((p) => {
                    const isSelected = p.id === editingProfile.id;
                    const hasKey = p.apiKey.trim().length > 0;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setEditingId(p.id);
                          setLocalStore((prev) => ({
                            ...prev,
                            activeProfileId: p.id,
                          }));
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                          isSelected
                            ? 'border-arena-electric bg-arena-electric text-white'
                            : 'border-arena-border bg-arena-canvas text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            hasKey ? 'bg-arena-emerald' : 'bg-amber-400'
                          }`}
                        />
                        <span>{p.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Presets */}
              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-slate-400">
                  Mẫu cấu hình nhanh:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {AI_PROVIDER_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.id)}
                      className="rounded-lg border border-arena-border bg-arena-canvas px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:border-sky-400 hover:text-white"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Tên gợi nhớ Profile
                  </label>
                  <input
                    type="text"
                    value={editingProfile.label}
                    onChange={(e) =>
                      updateEditingProfile({ label: e.target.value })
                    }
                    className="w-full rounded-xl border border-arena-border bg-arena-canvas px-3 py-2 text-xs text-white focus:border-arena-electric focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Giao thức API
                  </label>
                  <select
                    value={editingProfile.kind}
                    onChange={(e) => {
                      const nextKind = e.target.value as AiProviderKind;
                      updateEditingProfile({
                        kind: nextKind,
                        baseUrl:
                          nextKind === 'openai_compatible'
                            ? editingProfile.baseUrl ||
                              'https://api.openai.com/v1'
                            : undefined,
                        model:
                          nextKind === 'gemini_native'
                            ? DEFAULT_GEMINI_MODEL
                            : 'gpt-4o-mini',
                      });
                    }}
                    className="w-full rounded-xl border border-arena-border bg-arena-canvas px-3 py-2 text-xs text-white focus:border-arena-electric focus:outline-none"
                  >
                    <option value="gemini_native">
                      Google Gemini Native (@google/genai)
                    </option>
                    <option value="openai_compatible">
                      OpenAI-Compatible (OpenAI / OpenRouter / Groq / DeepSeek / Ollama)
                    </option>
                  </select>
                </div>
              </div>

              {editingProfile.kind === 'openai_compatible' ? (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Base URL (kết thúc bằng /v1)
                    </label>
                    <input
                      type="url"
                      value={editingProfile.baseUrl ?? ''}
                      onChange={(e) =>
                        updateEditingProfile({ baseUrl: e.target.value })
                      }
                      placeholder="https://openrouter.ai/api/v1"
                      className="w-full rounded-xl border border-arena-border bg-arena-canvas px-3 py-2 font-mono text-xs text-white focus:border-arena-electric focus:outline-none"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={editingProfile.supportsVision !== false}
                      onChange={(e) =>
                        updateEditingProfile({
                          supportsVision: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-arena-emerald"
                    />
                    Model hỗ trợ Vision (gửi ảnh trang PDF 180 DPI kèm text đối chiếu)
                  </label>
                </div>
              ) : null}

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="gemini-api-key-input"
                    className="mb-1 block text-xs font-semibold text-slate-300"
                  >
                    API Key
                  </label>
                  <div className="relative">
                    <input
                      id="gemini-api-key-input"
                      type={showKey ? 'text' : 'password'}
                      value={editingProfile.apiKey}
                      onChange={(e) => {
                        setModelTestResult(null);
                        setMigrationToast(null);
                        updateEditingProfile({ apiKey: e.target.value });
                      }}
                      onBlur={() => {
                        if (editingProfile.apiKey.trim()) {
                          void runModelDiscovery(editingProfile, false);
                        }
                      }}
                      placeholder={
                        editingProfile.kind === 'gemini_native'
                          ? 'AIzaSy...'
                          : 'sk-...'
                      }
                      autoComplete="off"
                      className="w-full rounded-xl border border-arena-border bg-arena-canvas px-3 py-2.5 pr-9 font-mono text-xs text-white placeholder-slate-500 focus:border-arena-electric focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((prev) => !prev)}
                      aria-label={showKey ? 'Ẩn API key' : 'Hiện API key'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-white"
                    >
                      {showKey ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {migrationToast ? (
                  <div
                    data-testid="model-migration-toast"
                    className="rounded-xl border border-amber-500/45 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200"
                  >
                    {migrationToast}
                  </div>
                ) : null}

                <ModelSelectorCombobox
                  value={editingProfile.model}
                  onChange={(nextModel) => {
                    setModelTestResult(null);
                    setMigrationToast(null);
                    updateEditingProfile({ model: nextModel });
                  }}
                  models={discoveredModels}
                  isLoading={isDiscoveringModels}
                  hasApiKey={
                    editingProfile.apiKey.trim().length > 0 ||
                    Boolean(editingProfile.baseUrl?.includes('localhost'))
                  }
                  discoveryNote={discoveryNote}
                  onRefresh={() => {
                    soundEngine.playClick();
                    setModelTestResult(null);
                    void runModelDiscovery(editingProfile, true);
                  }}
                  onTestModel={async () => {
                    soundEngine.playClick();
                    setIsTestingModel(true);
                    setModelTestResult(null);
                    try {
                      const res = await testProviderModel(
                        editingProfile,
                        editingProfile.model
                      );
                      setModelTestResult(res);
                      if (res.ok) soundEngine.playCorrect(1);
                      else soundEngine.playWrong();
                    } finally {
                      setIsTestingModel(false);
                    }
                  }}
                  isTesting={isTestingModel}
                  testResult={modelTestResult}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleClearKey}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa Key
                  </button>
                  {localStore.profiles.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => handleDeleteProfile(editingProfile.id)}
                      className="rounded-xl border border-arena-border bg-arena-canvas px-3 py-2 text-xs font-semibold text-slate-300 hover:text-rose-300"
                    >
                      Xóa Profile
                    </button>
                  ) : null}
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl border-b-4 border-arena-electricDark bg-arena-electric px-5 py-2 text-xs font-extrabold text-white transition active:translate-y-0.5 sm:text-sm"
                >
                  Lưu &amp; Kích Hoạt
                </button>
              </div>
            </form>
          ) : activeTab === 'cloud' ? (
            <div className="space-y-4">
              {!supabaseReady ? (
                <div
                  data-testid="cloud-local-fallback-card"
                  className="space-y-3 rounded-xl border border-arena-border bg-arena-canvas/70 p-4 text-xs text-slate-300"
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <CloudOff className="h-4 w-4 text-amber-300" />
                    Chế độ Local-First (Chưa gắn biến môi trường Supabase)
                  </div>
                  <p className="leading-relaxed">
                    Ứng dụng vẫn hoạt động 100% bình thường trên trình duyệt với{' '}
                    <code className="font-mono text-sky-300">IndexedDB</code>.
                    Để bật đồng bộ tự động giữa Laptop &amp; Điện thoại qua
                    Supabase miễn phí:
                  </p>
                  <ol className="list-decimal space-y-1 pl-4 text-slate-300">
                    <li>
                      Chạy tệp{' '}
                      <code className="font-mono text-emerald-300">
                        supabase/schema.sql
                      </code>{' '}
                      trong Supabase SQL Editor.
                    </li>
                    <li>
                      Thêm{' '}
                      <code className="font-mono text-sky-300">
                        NEXT_PUBLIC_SUPABASE_URL
                      </code>{' '}
                      và{' '}
                      <code className="font-mono text-sky-300">
                        NEXT_PUBLIC_SUPABASE_ANON_KEY
                      </code>{' '}
                      vào <code className="font-mono">.env.local</code> hoặc Vercel.
                    </li>
                  </ol>
                  <p className="text-[11px] text-slate-400">
                    Xem hướng dẫn chi tiết từng bước trong tệp{' '}
                    <code className="font-mono text-white">DEPLOY_GUIDE.md</code>.
                  </p>
                </div>
              ) : connectedUserId ? (
                <div className="space-y-3 rounded-xl border border-sky-500/35 bg-sky-950/20 p-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-white">
                      <Cloud className="h-4 w-4 text-sky-300" />
                      Đã kết nối: {connectedUserEmail}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await signOutCloud();
                        setConnectedUserEmail(null);
                        setConnectedUserId(null);
                        setStatusMessage({
                          type: 'success',
                          text: 'Đã đăng xuất khỏi tài khoản đồng bộ đám mây.',
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs font-bold text-rose-200"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Đăng xuất
                    </button>
                  </div>

                  <p className="text-slate-300">
                    Mọi tài liệu PDF, câu hỏi sửa tay và lịch sử ôn tập sẽ tự
                    đồng bộ hai chiều theo mốc thời gian{' '}
                    <code className="font-mono">updated_at</code> mới nhất. API
                    Key AI luôn giữ riêng trên từng thiết bị.
                  </p>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setStatusMessage(null);
                      try {
                        const res = await syncAllWithSupabase(connectedUserId);
                        soundEngine.playCorrect(2);
                        setStatusMessage({
                          type: 'success',
                          text: `Đồng bộ hoàn tất! Đã đẩy ${res.pushedCount} mục, tải về ${res.pulledCount} mục.`,
                        });
                      } catch (err) {
                        soundEngine.playWrong();
                        setStatusMessage({
                          type: 'error',
                          text:
                            err instanceof Error
                              ? err.message
                              : 'Đồng bộ thất bại.',
                        });
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="inline-flex items-center gap-2 rounded-xl border-b-4 border-arena-electricDark bg-arena-electric px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50"
                  >
                    <RefreshCw className="h-4 w-4" />
                    Đồng bộ ngay
                  </button>
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-arena-border bg-arena-canvas/70 p-4 text-xs">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Cloud className="h-4 w-4 text-sky-400" />
                    Đăng nhập để đồng bộ Laptop ↔ Điện thoại
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      type="email"
                      value={cloudEmail}
                      onChange={(e) => setCloudEmail(e.target.value)}
                      placeholder="Email của bạn..."
                      className="rounded-xl border border-arena-border bg-arena-surface px-3 py-2 text-xs text-white"
                    />
                    <input
                      type="password"
                      value={cloudPassword}
                      onChange={(e) => setCloudPassword(e.target.value)}
                      placeholder="Mật khẩu (tối thiểu 6 ký tự)..."
                      className="rounded-xl border border-arena-border bg-arena-surface px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy || !cloudEmail.trim() || !cloudPassword}
                      onClick={async () => {
                        setBusy(true);
                        setStatusMessage(null);
                        try {
                          const user = await signInWithPassword(
                            cloudEmail,
                            cloudPassword
                          );
                          setConnectedUserEmail(user.email ?? cloudEmail);
                          setConnectedUserId(user.id);
                          const res = await syncAllWithSupabase(user.id);
                          setStatusMessage({
                            type: 'success',
                            text: `Đăng nhập & đồng bộ thành công (đẩy ${res.pushedCount}, tải ${res.pulledCount} mục).`,
                          });
                        } catch (err) {
                          setStatusMessage({
                            type: 'error',
                            text:
                              err instanceof Error
                                ? err.message
                                : 'Đăng nhập thất bại.',
                          });
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="rounded-xl border-b-4 border-arena-electricDark bg-arena-electric px-4 py-2 font-extrabold text-white disabled:opacity-50"
                    >
                      Đăng nhập
                    </button>

                    <button
                      type="button"
                      disabled={busy || !cloudEmail.trim() || cloudPassword.length < 6}
                      onClick={async () => {
                        setBusy(true);
                        setStatusMessage(null);
                        try {
                          const res = await signUpWithPassword(
                            cloudEmail,
                            cloudPassword
                          );
                          if (res.user && !res.needsEmailConfirm) {
                            setConnectedUserEmail(res.user.email ?? cloudEmail);
                            setConnectedUserId(res.user.id);
                          }
                          setStatusMessage({
                            type: 'success',
                            text: res.needsEmailConfirm
                              ? 'Đã tạo tài khoản! Vui lòng mở email xác nhận rồi đăng nhập.'
                              : 'Đã tạo tài khoản và đăng nhập thành công!',
                          });
                        } catch (err) {
                          setStatusMessage({
                            type: 'error',
                            text:
                              err instanceof Error
                                ? err.message
                                : 'Đăng ký thất bại.',
                          });
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="rounded-xl border border-arena-border bg-arena-surface px-4 py-2 font-bold text-white disabled:opacity-50"
                    >
                      Đăng ký mới
                    </button>

                    <button
                      type="button"
                      disabled={busy || !cloudEmail.trim()}
                      onClick={async () => {
                        setBusy(true);
                        setStatusMessage(null);
                        try {
                          await sendMagicLink(cloudEmail);
                          setStatusMessage({
                            type: 'success',
                            text: 'Đã gửi Magic Link tới email của bạn! Bấm link trên thiết bị này để đăng nhập.',
                          });
                        } catch (err) {
                          setStatusMessage({
                            type: 'error',
                            text:
                              err instanceof Error
                                ? err.message
                                : 'Không gửi được Magic Link.',
                          });
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-2 font-bold text-sky-200 disabled:opacity-50"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Gửi Magic Link
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-arena-border bg-arena-canvas/70 p-3.5">
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
                  <Database className="h-4 w-4 text-arena-emerald" />
                  Xuất toàn bộ cơ sở dữ liệu IndexedDB
                </div>
                <p className="mb-3 text-xs text-slate-400">
                  Bao gồm toàn bộ tài liệu, chương mục, câu hỏi đã sửa, lịch sử
                  trả lời, kho lỗi sai, phiên học và điểm XP.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleExport}
                  className="inline-flex items-center gap-2 rounded-xl border-b-4 border-arena-emeraldDark bg-arena-emerald px-4 py-2 text-xs font-bold text-arena-canvas transition hover:brightness-105 active:translate-y-0.5 disabled:opacity-60"
                >
                  <Download className="h-4 w-4" />
                  Tải xuống Backup (.json)
                </button>
              </div>

              <div className="rounded-xl border border-arena-border bg-arena-canvas/70 p-3.5">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                    <Upload className="h-4 w-4 text-arena-electric" />
                    Khôi phục từ tệp sao lưu (.json)
                  </span>
                  <div className="flex items-center gap-1 rounded-lg bg-arena-elevated p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setImportStrategy('replace')}
                      className={`rounded-md px-2.5 py-1 font-medium ${
                        importStrategy === 'replace'
                          ? 'bg-arena-electric text-white'
                          : 'text-slate-400'
                      }`}
                    >
                      Ghi đè toàn bộ
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportStrategy('merge')}
                      className={`rounded-md px-2.5 py-1 font-medium ${
                        importStrategy === 'merge'
                          ? 'bg-arena-electric text-white'
                          : 'text-slate-400'
                      }`}
                    >
                      Gộp dữ liệu
                    </button>
                  </div>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  disabled={busy}
                  onChange={handleImportFile}
                  className="block w-full cursor-pointer text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-arena-elevated file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-arena-electric"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-arena-border bg-arena-canvas/50 px-3.5 py-2.5">
                <span className="text-xs text-slate-300">
                  Khôi phục lại 24 câu hỏi Demo gốc (giữ nguyên dữ liệu khác)
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResetDemo}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-60"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Nạp lại Demo
                </button>
              </div>
            </div>
          )}

          {statusMessage ? (
            <div
              className={`mt-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                statusMessage.type === 'success'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
              }`}
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{statusMessage.text}</span>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

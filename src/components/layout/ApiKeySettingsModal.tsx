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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/60 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Cấu hình Cổng AI đa nhà cung cấp, Cloud Sync và Sao lưu dữ liệu"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border-2 border-[#18181B] bg-white shadow-tactile-lg">
        <div className="flex items-center justify-between border-b-2 border-[#18181B] bg-[#FFFDF7] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#FFBE0B] text-[#18181B] shadow-tactile-sm">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-[#18181B]">
                Cài Đặt Cổng AI, Cloud Sync &amp; Sao Lưu
              </h2>
              <p className="text-xs font-medium text-[#52525B]">
                API Key chỉ lưu cục bộ (localStorage) · Hỗ trợ Gemini &amp; OpenAI-Compatible
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cài đặt"
            className="rounded-xl border-2 border-[#18181B] bg-white p-1.5 text-[#18181B] hover:bg-[#F4F4F5]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex overflow-x-auto border-b-2 border-[#18181B] bg-white px-5 pt-2.5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('api');
              setStatusMessage(null);
            }}
            className={`mr-4 shrink-0 border-b-[3px] pb-2.5 text-xs font-black transition-colors sm:text-sm ${
              activeTab === 'api'
                ? 'border-[#2563EB] text-[#2563EB]'
                : 'border-transparent text-[#52525B] hover:text-[#18181B]'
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
            className={`mr-4 shrink-0 border-b-[3px] pb-2.5 text-xs font-black transition-colors sm:text-sm ${
              activeTab === 'cloud'
                ? 'border-[#2563EB] text-[#2563EB]'
                : 'border-transparent text-[#52525B] hover:text-[#18181B]'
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
            className={`shrink-0 border-b-[3px] pb-2.5 text-xs font-black transition-colors sm:text-sm ${
              activeTab === 'backup'
                ? 'border-[#10B981] text-[#059669]'
                : 'border-transparent text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            Sao lưu (.json)
          </button>
        </div>

        <div className="p-5">
          {activeTab === 'api' ? (
            <form onSubmit={handleSavePool} className="space-y-4">
              <div className="rounded-2xl border-2 border-[#18181B] bg-[#ECFDF5] p-3 text-xs leading-relaxed text-[#065F46]">
                <div className="mb-1 flex items-center gap-1.5 font-black text-[#065F46]">
                  <ShieldCheck className="h-4 w-4" />
                  Bảo mật cục bộ &amp; Key Pool chống đứt quãng
                </div>
                Lưu nhiều API Key (Gemini Native, OpenAI, OpenRouter, Groq,
                DeepSeek, Ollama). Khi 1 Key hết token, bạn đổi sang Key dự
                phòng chỉ với 1 chạm mà không mất trang PDF đang xử lý.
              </div>

              {/* Key Pool Pills */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-[#18181B]">
                    Danh sách API Profile (bấm để chọn &amp; chỉnh):
                  </span>
                  <button
                    type="button"
                    onClick={handleAddBackupProfile}
                    data-testid="add-provider-profile-btn"
                    className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#EFF6FF] px-2.5 py-1 text-xs font-black text-[#1D4ED8] shadow-tactile-sm hover:bg-[#DBEAFE]"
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
                        className={`inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] px-3 py-1.5 text-xs font-extrabold transition ${
                          isSelected
                            ? 'bg-[#2563EB] text-white shadow-tactile-sm'
                            : 'bg-[#FFFDF7] text-[#18181B] hover:bg-[#F4F4F5]'
                        }`}
                      >
                        <span
                          className={`h-2.5 w-2.5 rounded-full border border-[#18181B] ${
                            hasKey ? 'bg-[#10B981]' : 'bg-[#FFBE0B]'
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
                <div className="mb-1.5 text-[11px] font-bold text-[#52525B]">
                  Mẫu cấu hình nhanh:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {AI_PROVIDER_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.id)}
                      className="rounded-lg border-2 border-[#18181B] bg-[#FFFDF7] px-2.5 py-1 text-[11px] font-extrabold text-[#18181B] hover:bg-[#EFF6FF]"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-black text-[#18181B]">
                    Tên gợi nhớ Profile
                  </label>
                  <input
                    type="text"
                    value={editingProfile.label}
                    onChange={(e) =>
                      updateEditingProfile({ label: e.target.value })
                    }
                    className="w-full rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs font-semibold text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-black text-[#18181B]">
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
                    className="w-full rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs font-semibold text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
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
                    <label className="mb-1 block text-xs font-black text-[#18181B]">
                      Base URL (kết thúc bằng /v1)
                    </label>
                    <input
                      type="url"
                      value={editingProfile.baseUrl ?? ''}
                      onChange={(e) =>
                        updateEditingProfile({ baseUrl: e.target.value })
                      }
                      placeholder="https://openrouter.ai/api/v1"
                      className="w-full rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 font-mono text-xs text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#18181B]">
                    <input
                      type="checkbox"
                      checked={editingProfile.supportsVision !== false}
                      onChange={(e) =>
                        updateEditingProfile({
                          supportsVision: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-[#10B981]"
                    />
                    Model hỗ trợ Vision (gửi ảnh trang PDF 180 DPI kèm text đối chiếu)
                  </label>
                </div>
              ) : null}

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="gemini-api-key-input"
                    className="mb-1 block text-xs font-black text-[#18181B]"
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
                      className="w-full rounded-xl border-2 border-[#18181B] bg-white px-3 py-2.5 pr-9 font-mono text-xs text-[#18181B] placeholder-[#71717A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((prev) => !prev)}
                      aria-label={showKey ? 'Ẩn API key' : 'Hiện API key'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[#52525B] hover:text-[#18181B]"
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
                    className="rounded-xl border-2 border-[#18181B] bg-[#FEF3C7] px-3 py-2 text-xs font-bold text-[#92400E]"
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
                    className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#FFE4E6] px-3 py-2 text-xs font-black text-[#BE123C] hover:brightness-95"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa Key
                  </button>
                  {localStore.profiles.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => handleDeleteProfile(editingProfile.id)}
                      className="rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs font-bold text-[#18181B] hover:bg-[#FFE4E6]"
                    >
                      Xóa Profile
                    </button>
                  ) : null}
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl border-2 border-[#18181B] bg-[#2563EB] px-5 py-2 text-xs font-black text-white shadow-tactile transition active:translate-x-[2px] active:translate-y-[2px] active:shadow-none sm:text-sm"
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
                  className="space-y-3 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4 text-xs text-[#18181B]"
                >
                  <div className="flex items-center gap-2 text-sm font-black text-[#18181B]">
                    <CloudOff className="h-4 w-4 text-[#D97706]" />
                    Chế độ Local-First (Chưa gắn biến môi trường Supabase)
                  </div>
                  <p className="leading-relaxed text-[#3F3F46]">
                    Ứng dụng vẫn hoạt động 100% bình thường trên trình duyệt với{' '}
                    <code className="rounded bg-[#EFF6FF] px-1 font-mono font-bold text-[#1D4ED8]">
                      IndexedDB
                    </code>
                    . Để bật đồng bộ tự động giữa Laptop &amp; Điện thoại qua
                    Supabase miễn phí:
                  </p>
                  <ol className="list-decimal space-y-1 pl-4 text-[#3F3F46]">
                    <li>
                      Chạy tệp{' '}
                      <code className="rounded bg-[#ECFDF5] px-1 font-mono font-bold text-[#065F46]">
                        supabase/schema.sql
                      </code>{' '}
                      trong Supabase SQL Editor.
                    </li>
                    <li>
                      Thêm{' '}
                      <code className="rounded bg-[#EFF6FF] px-1 font-mono font-bold text-[#1D4ED8]">
                        NEXT_PUBLIC_SUPABASE_URL
                      </code>{' '}
                      và{' '}
                      <code className="rounded bg-[#EFF6FF] px-1 font-mono font-bold text-[#1D4ED8]">
                        NEXT_PUBLIC_SUPABASE_ANON_KEY
                      </code>{' '}
                      vào <code className="font-mono font-bold">.env.local</code> hoặc Vercel.
                    </li>
                  </ol>
                  <p className="text-[11px] font-medium text-[#52525B]">
                    Xem hướng dẫn chi tiết từng bước trong tệp{' '}
                    <code className="font-mono font-bold text-[#18181B]">
                      DEPLOY_GUIDE.md
                    </code>
                    .
                  </p>
                </div>
              ) : connectedUserId ? (
                <div className="space-y-3 rounded-2xl border-2 border-[#18181B] bg-[#EFF6FF] p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-black text-[#18181B]">
                      <Cloud className="h-4 w-4 text-[#2563EB]" />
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
                      className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#FFE4E6] px-2.5 py-1 text-xs font-black text-[#BE123C]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Đăng xuất
                    </button>
                  </div>

                  <p className="font-medium text-[#3F3F46]">
                    Mọi tài liệu PDF, câu hỏi sửa tay và lịch sử ôn tập sẽ tự
                    đồng bộ hai chiều theo mốc thời gian{' '}
                    <code className="font-mono font-bold text-[#18181B]">
                      updated_at
                    </code>{' '}
                    mới nhất. API Key AI luôn giữ riêng trên từng thiết bị.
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
                    className="inline-flex items-center gap-2 rounded-xl border-2 border-[#18181B] bg-[#2563EB] px-4 py-2 text-xs font-black text-white shadow-tactile transition active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-50"
                  >
                    <RefreshCw className="h-4 w-4" />
                    Đồng bộ ngay
                  </button>
                </div>
              ) : (
                <div className="space-y-3 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4 text-xs">
                  <div className="flex items-center gap-2 text-sm font-black text-[#18181B]">
                    <Cloud className="h-4 w-4 text-[#2563EB]" />
                    Đăng nhập để đồng bộ Laptop ↔ Điện thoại
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      type="email"
                      value={cloudEmail}
                      onChange={(e) => setCloudEmail(e.target.value)}
                      placeholder="Email của bạn..."
                      className="rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs text-[#18181B]"
                    />
                    <input
                      type="password"
                      value={cloudPassword}
                      onChange={(e) => setCloudPassword(e.target.value)}
                      placeholder="Mật khẩu (tối thiểu 6 ký tự)..."
                      className="rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs text-[#18181B]"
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
                      className="rounded-xl border-2 border-[#18181B] bg-[#2563EB] px-4 py-2 font-black text-white shadow-tactile-sm disabled:opacity-50"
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
                      className="rounded-xl border-2 border-[#18181B] bg-white px-4 py-2 font-black text-[#18181B] disabled:opacity-50"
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
                      className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#EFF6FF] px-3 py-2 font-black text-[#1D4ED8] disabled:opacity-50"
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
              <div className="rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4 shadow-tactile-sm">
                <div className="mb-2 flex items-center gap-2 text-sm font-black text-[#18181B]">
                  <Database className="h-4 w-4 text-[#059669]" />
                  Xuất toàn bộ cơ sở dữ liệu IndexedDB
                </div>
                <p className="mb-3 text-xs font-medium text-[#52525B]">
                  Bao gồm toàn bộ tài liệu, chương mục, câu hỏi đã sửa, lịch sử
                  trả lời, kho lỗi sai, phiên học và điểm XP.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleExport}
                  className="inline-flex items-center gap-2 rounded-xl border-2 border-[#18181B] bg-[#10B981] px-4 py-2 text-xs font-black text-[#18181B] shadow-tactile transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-60"
                >
                  <Download className="h-4 w-4" />
                  Tải xuống Backup (.json)
                </button>
              </div>

              <div className="rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4 shadow-tactile-sm">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-black text-[#18181B]">
                    <Upload className="h-4 w-4 text-[#2563EB]" />
                    Khôi phục từ tệp sao lưu (.json)
                  </span>
                  <div className="flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-white p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setImportStrategy('replace')}
                      className={`rounded-lg px-2.5 py-1 font-bold ${
                        importStrategy === 'replace'
                          ? 'bg-[#2563EB] text-white'
                          : 'text-[#52525B]'
                      }`}
                    >
                      Ghi đè toàn bộ
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportStrategy('merge')}
                      className={`rounded-lg px-2.5 py-1 font-bold ${
                        importStrategy === 'merge'
                          ? 'bg-[#2563EB] text-white'
                          : 'text-[#52525B]'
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
                  className="block w-full cursor-pointer text-xs text-[#18181B] file:mr-3 file:rounded-lg file:border-2 file:border-[#18181B] file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-black file:text-[#18181B] hover:file:bg-[#EFF6FF]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#18181B] bg-[#FEF9C3] px-4 py-3">
                <span className="text-xs font-bold text-[#854D0E]">
                  Khôi phục lại 24 câu hỏi Demo gốc (giữ nguyên dữ liệu khác)
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResetDemo}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-white px-3 py-1.5 text-xs font-black text-[#18181B] hover:bg-[#FFFDF7] disabled:opacity-60"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Nạp lại Demo
                </button>
              </div>
            </div>
          )}

          {statusMessage ? (
            <div
              className={`mt-4 flex items-start gap-2 rounded-2xl border-2 border-[#18181B] px-3.5 py-2.5 text-xs font-bold ${
                statusMessage.type === 'success'
                  ? 'bg-[#D1FAE5] text-[#065F46]'
                  : 'bg-[#FFE4E6] text-[#9F1239]'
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

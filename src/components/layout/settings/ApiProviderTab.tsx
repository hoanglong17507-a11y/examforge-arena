'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Plus, ShieldCheck, Trash2 } from 'lucide-react';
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
import { soundEngine } from '@/lib/audio/soundEngine';
import { createId } from '@/lib/utils/id';
import type {
  AiProviderKind,
  AiProviderProfile,
  AiProviderStore,
} from '@/types/arena';

export interface SettingsStatusMessage {
  type: 'success' | 'error';
  text: string;
}

interface ApiProviderTabProps {
  isOpen: boolean;
  localStore: AiProviderStore;
  setLocalStore: React.Dispatch<React.SetStateAction<AiProviderStore>>;
  editingId: string;
  setEditingId: React.Dispatch<React.SetStateAction<string>>;
  onSaveProviderStore: (next: AiProviderStore) => void;
  onStatusMessage: (msg: SettingsStatusMessage | null) => void;
}

export function ApiProviderTab({
  isOpen,
  localStore,
  setLocalStore,
  editingId,
  setEditingId,
  onSaveProviderStore,
  onStatusMessage,
}: ApiProviderTabProps) {
  const [showKey, setShowKey] = useState(false);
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
  const localStoreRef = useRef<AiProviderStore>(localStore);

  useEffect(() => {
    localStoreRef.current = localStore;
  }, [localStore]);

  const editingProfile =
    localStore.profiles.find((p) => p.id === editingId) ??
    localStore.profiles[0];

  useEffect(() => {
    if (isOpen) {
      setMigrationToast(null);
      setModelTestResult(null);
      setDiscoveryNote(null);
    }
  }, [isOpen]);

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

        if (!res.fallbackUsed && res.models.length > 0) {
          const currentClean = profileSnapshot.model
            .trim()
            .replace(/^models\//, '');
          const existsInPool = res.models.some((m) => m.id === currentClean);
          if (!existsInPool) {
            const recommended = res.models[0].id;
            const currentStore = localStoreRef.current;
            const nextStore: AiProviderStore = {
              ...currentStore,
              profiles: currentStore.profiles.map((p) =>
                p.id === profileSnapshot.id ? { ...p, model: recommended } : p
              ),
            };
            localStoreRef.current = nextStore;
            setLocalStore(nextStore);
            onSaveProviderStore(nextStore);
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
    [onSaveProviderStore, setLocalStore]
  );

  useEffect(() => {
    if (!isOpen) return;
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
    editingProfile.id,
    editingProfile.kind,
    editingProfile.apiKey,
    editingProfile.baseUrl,
  ]);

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
    onStatusMessage(null);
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
    onStatusMessage({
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
    onStatusMessage({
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
    onStatusMessage({
      type: 'success',
      text: 'Đã xóa API Key của hồ sơ đang chọn.',
    });
  };

  return (
    <form onSubmit={handleSavePool} className="space-y-4">
      <div className="rounded-2xl border-2 border-[#18181B] bg-[#ECFDF5] p-3 text-xs leading-relaxed text-[#065F46]">
        <div className="mb-1 flex items-center gap-1.5 font-black text-[#065F46]">
          <ShieldCheck className="h-4 w-4" />
          Bảo mật cục bộ &amp; Key Pool chống đứt quãng
        </div>
        Lưu nhiều API Key (Gemini Native, OpenAI, OpenRouter, Groq, DeepSeek,
        Ollama). Khi 1 Key hết token, bạn đổi sang Key dự phòng chỉ với 1 chạm
        mà không mất trang PDF đang xử lý.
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
            onChange={(e) => updateEditingProfile({ label: e.target.value })}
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
                    ? editingProfile.baseUrl || 'https://api.openai.com/v1'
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
                editingProfile.kind === 'gemini_native' ? 'AIzaSy...' : 'sk-...'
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
  );
}

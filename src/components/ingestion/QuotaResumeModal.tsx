'use client';

import React, { useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  KeyRound,
  Play,
  Plus,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { IngestionBatchResult } from '@/lib/ai/ingestionPipeline';
import { useArena } from '@/components/providers/ArenaProvider';
import {
  AI_PROVIDER_PRESETS,
  DEFAULT_GEMINI_MODEL,
} from '@/lib/settings/aiProviders';
import { createId } from '@/lib/utils/id';
import type { AiProviderKind, AiProviderProfile } from '@/types/arena';

interface QuotaResumeModalProps {
  isOpen: boolean;
  pausedResult: IngestionBatchResult | null;
  onResume: () => void;
  onClose: () => void;
}

const QUOTA_TITLE: Record<number, string> = {
  429: 'API đạt giới hạn tốc độ / Hết lượt miễn phí (HTTP 429)',
  402: 'Tài khoản API đã hết Credit / Hạn mức (HTTP 402)',
  401: 'API Key không hợp lệ hoặc đã bị thu hồi (HTTP 401)',
  403: 'API Key không có quyền truy cập mô hình này (HTTP 403)',
};

export function QuotaResumeModal({
  isOpen,
  pausedResult,
  onResume,
  onClose,
}: QuotaResumeModalProps) {
  const { providerStore, updateProviderStore, openSettingsModal } = useArena();
  const [quickKind, setQuickKind] = useState<AiProviderKind>('gemini_native');
  const [quickLabel, setQuickLabel] = useState('API Dự Phòng');
  const [quickBaseUrl, setQuickBaseUrl] = useState('https://api.openai.com/v1');
  const [quickModel, setQuickModel] = useState(DEFAULT_GEMINI_MODEL);
  const [quickApiKey, setQuickApiKey] = useState('');

  if (!isOpen || !pausedResult || !pausedResult.resumeState) return null;

  const {
    quotaError,
    errorMessage,
    pausedAtLabel,
    totalQuestionsCreated,
    totalTopicsCreated,
  } = pausedResult;

  const modalTitle = quotaError
    ? (QUOTA_TITLE[quotaError.statusCode] ?? 'API Tạm Dừng Do Hạn Mức')
    : 'API Gặp Lỗi — Đã Bảo Toàn Tiến Độ';
  const modalSubtitle = quotaError
    ? `Nhà cung cấp: ${quotaError.providerLabel}`
    : 'Bạn có thể đổi API Key / quét lại Model rồi bấm Tiếp tục ngay';
  const checkpointLabel =
    quotaError?.pausedAtLabel || pausedAtLabel || 'Điểm tạm dừng hiện tại';

  const handleSelectProfile = (profileId: string) => {
    updateProviderStore({
      ...providerStore,
      activeProfileId: profileId,
    });
  };

  const handleAddQuickAndResume = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickApiKey.trim()) return;
    const newProfile: AiProviderProfile = {
      id: createId('prov'),
      label: quickLabel.trim() || 'API Dự Phòng',
      kind: quickKind,
      apiKey: quickApiKey.trim(),
      baseUrl: quickKind === 'openai_compatible' ? quickBaseUrl.trim() : undefined,
      model: quickModel.trim().replace(/^models\//, '') || DEFAULT_GEMINI_MODEL,
      supportsVision: true,
    };
    updateProviderStore({
      activeProfileId: newProfile.id,
      profiles: [...providerStore.profiles, newProfile],
    });
    setQuickApiKey('');
    onResume();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Cảnh báo lỗi API và Tiếp tục xử lý"
      data-testid="quota-resume-modal"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border-2 border-[#18181B] bg-white shadow-tactile-lg">
        <div className="flex items-center justify-between border-b-2 border-[#18181B] bg-[#FEF9C3] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#FFBE0B] text-[#18181B] shadow-tactile-sm">
              <AlertOctagon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-[#18181B]">
                {modalTitle}
              </h2>
              <p className="text-xs font-bold text-[#854D0E]">
                {modalSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng thông báo"
            className="rounded-xl border-2 border-[#18181B] bg-white p-1.5 text-[#18181B] hover:bg-[#F4F4F5]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Zero-loss summary */}
          <div className="rounded-2xl border-2 border-[#18181B] bg-[#ECFDF5] p-3.5 text-xs font-medium text-[#065F46]">
            <div className="mb-1 flex items-center gap-1.5 font-black text-[#065F46]">
              <ShieldCheck className="h-4 w-4" />
              Tiến độ đã được bảo toàn 100% (Zero-Loss Checkpoint)
            </div>
            <p>
              Đã lưu an toàn{' '}
              <strong className="font-black text-[#18181B]">
                {totalTopicsCreated} chương
              </strong>{' '}
              và{' '}
              <strong className="font-black text-[#18181B]">
                {totalQuestionsCreated} câu hỏi
              </strong>{' '}
              vào IndexedDB. Điểm tạm dừng:{' '}
              <strong className="font-black text-[#B45309]">
                {checkpointLabel}
              </strong>
              .
            </p>
            {errorMessage && !quotaError ? (
              <p className="mt-2 rounded-xl border border-[#F59E0B] bg-white/80 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#9F1239] break-words">
                Chi tiết lỗi: {errorMessage}
              </p>
            ) : null}
          </div>

          {/* Open full Settings to scan/change model */}
          <button
            type="button"
            onClick={() => {
              onClose();
              openSettingsModal('api');
            }}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#EFF6FF] px-4 py-2.5 text-xs font-black text-[#1D4ED8] hover:brightness-95"
          >
            <Settings className="h-4 w-4" />
            Mở Cài đặt AI &amp; Quét Model (vẫn giữ điểm tạm dừng)
          </button>

          {/* Switch existing backup profile */}
          {providerStore.profiles.length > 0 ? (
            <div className="space-y-2">
              <div className="text-xs font-black text-[#18181B]">
                Chọn nhanh API dự phòng trong Key Pool:
              </div>
              <div className="space-y-1.5">
                {providerStore.profiles.map((p) => {
                  const isActive = p.id === providerStore.activeProfileId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectProfile(p.id)}
                      className={`flex w-full items-center justify-between rounded-2xl border-2 px-3.5 py-2.5 text-left text-xs transition ${
                        isActive
                          ? 'border-[#18181B] bg-[#EFF6FF] text-[#18181B]'
                          : 'border-[#D4D4D8] bg-[#FFFDF7] text-[#52525B] hover:border-[#18181B]'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="truncate font-extrabold text-[#18181B]">
                          {p.label}
                        </div>
                        <div className="truncate font-mono text-[11px] text-[#52525B]">
                          {p.kind === 'gemini_native'
                            ? 'Gemini Native'
                            : p.baseUrl}{' '}
                          · {p.model}
                        </div>
                      </div>
                      {isActive ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={onResume}
                data-testid="modal-resume-btn"
                className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#10B981] px-4 py-2.5 text-xs font-black text-[#18181B] shadow-tactile-sm transition active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
              >
                <Play className="h-4 w-4" />
                Đổi API &amp; Tiếp tục ngay (Resume)
              </button>
            </div>
          ) : null}

          {/* Quick paste new key */}
          <form
            onSubmit={handleAddQuickAndResume}
            className="space-y-3 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4"
          >
            <div className="flex items-center gap-1.5 text-xs font-black text-[#2563EB]">
              <Plus className="h-4 w-4" />
              Hoặc dán nhanh 1 API Key mới để chạy tiếp ngay:
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <select
                value={quickKind}
                onChange={(e) => {
                  const k = e.target.value as AiProviderKind;
                  setQuickKind(k);
                  if (k === 'gemini_native') {
                    setQuickModel(DEFAULT_GEMINI_MODEL);
                  } else {
                    const preset = AI_PROVIDER_PRESETS[1];
                    setQuickBaseUrl(preset.baseUrl);
                    setQuickModel(preset.defaultModel);
                  }
                }}
                className="rounded-xl border-2 border-[#18181B] bg-white px-2.5 py-2 text-xs font-semibold text-[#18181B]"
              >
                <option value="gemini_native">Google Gemini Native</option>
                <option value="openai_compatible">
                  OpenAI / OpenRouter / Groq / DeepSeek
                </option>
              </select>

              <input
                type="text"
                value={quickLabel}
                onChange={(e) => setQuickLabel(e.target.value)}
                placeholder="Tên gợi nhớ (VD: Key dự phòng 2)"
                className="rounded-xl border-2 border-[#18181B] bg-white px-2.5 py-2 text-xs font-semibold text-[#18181B]"
              />
            </div>

            {quickKind === 'openai_compatible' ? (
              <input
                type="url"
                value={quickBaseUrl}
                onChange={(e) => setQuickBaseUrl(e.target.value)}
                placeholder="Base URL (VD: https://openrouter.ai/api/v1)"
                className="w-full rounded-xl border-2 border-[#18181B] bg-white px-2.5 py-2 font-mono text-xs text-[#18181B]"
              />
            ) : null}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                value={quickModel}
                onChange={(e) => setQuickModel(e.target.value)}
                placeholder="Model ID"
                className="rounded-xl border-2 border-[#18181B] bg-white px-2.5 py-2 font-mono text-xs text-[#18181B]"
              />
              <div className="relative">
                <KeyRound className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#52525B]" />
                <input
                  type="password"
                  value={quickApiKey}
                  onChange={(e) => setQuickApiKey(e.target.value)}
                  placeholder="Dán API Key mới..."
                  className="w-full rounded-xl border-2 border-[#18181B] bg-white py-2 pl-8 pr-2.5 font-mono text-xs text-[#18181B]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!quickApiKey.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#2563EB] px-4 py-2.5 text-xs font-black text-white shadow-tactile-sm transition active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              Lưu Key Mới &amp; Tiếp Tục Đúng Trang Đang Dở
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

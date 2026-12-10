'use client';

import React, { useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  KeyRound,
  Play,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { IngestionBatchResult } from '@/lib/ai/ingestionPipeline';
import {
  AI_PROVIDER_PRESETS,
  DEFAULT_GEMINI_MODEL,
  loadProviderStore,
  setActiveProviderProfile,
  upsertProviderProfile,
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
  const [store, setStore] = useState(() => loadProviderStore());
  const [quickKind, setQuickKind] = useState<AiProviderKind>('gemini_native');
  const [quickLabel, setQuickLabel] = useState('API Dự Phòng');
  const [quickBaseUrl, setQuickBaseUrl] = useState('https://api.openai.com/v1');
  const [quickModel, setQuickModel] = useState(DEFAULT_GEMINI_MODEL);
  const [quickApiKey, setQuickApiKey] = useState('');

  if (!isOpen || !pausedResult || !pausedResult.quotaError) return null;

  const { quotaError, totalQuestionsCreated, totalTopicsCreated } = pausedResult;

  const handleSelectProfile = (profileId: string) => {
    const next = setActiveProviderProfile(profileId);
    setStore(next);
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
    const updated = upsertProviderProfile(newProfile, true);
    setStore(updated);
    setQuickApiKey('');
    onResume();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Cảnh báo hết hạn mức API và Tiếp tục xử lý"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border-2 border-amber-500/60 bg-arena-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-arena-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
              <AlertOctagon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                {QUOTA_TITLE[quotaError.statusCode] ?? 'API Tạm Dừng Do Hạn Mức'}
              </h2>
              <p className="text-xs text-slate-400">
                Nhà cung cấp: {quotaError.providerLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng thông báo"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-arena-elevated hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Zero-loss summary */}
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs text-emerald-100">
            <div className="mb-1 flex items-center gap-1.5 font-extrabold text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              Tiến độ đã được bảo toàn 100% (Zero-Loss Checkpoint)
            </div>
            <p>
              Đã lưu an toàn{' '}
              <strong className="text-white">
                {totalTopicsCreated} chương
              </strong>{' '}
              và{' '}
              <strong className="text-white">
                {totalQuestionsCreated} câu hỏi
              </strong>{' '}
              vào IndexedDB. Điểm tạm dừng:{' '}
              <strong className="text-amber-200">
                {quotaError.pausedAtLabel}
              </strong>
              .
            </p>
          </div>

          {/* Switch existing backup profile */}
          {store.profiles.length > 0 ? (
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-300">
                Chọn nhanh API dự phòng trong Key Pool:
              </div>
              <div className="space-y-1.5">
                {store.profiles.map((p) => {
                  const isActive = p.id === store.activeProfileId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectProfile(p.id)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                        isActive
                          ? 'border-arena-electric bg-arena-elevated text-white'
                          : 'border-arena-border bg-arena-canvas/70 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <div>
                        <div className="font-bold">{p.label}</div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {p.kind === 'gemini_native'
                            ? 'Gemini Native'
                            : p.baseUrl}{' '}
                          · {p.model}
                        </div>
                      </div>
                      {isActive ? (
                        <CheckCircle2 className="h-4 w-4 text-arena-emerald" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={onResume}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-b-4 border-arena-emeraldDark bg-arena-emerald px-4 py-2.5 text-xs font-extrabold text-arena-canvas transition active:translate-y-0.5"
              >
                <Play className="h-4 w-4" />
                Đổi API &amp; Tiếp tục ngay (Resume)
              </button>
            </div>
          ) : null}

          {/* Quick paste new key */}
          <form
            onSubmit={handleAddQuickAndResume}
            className="space-y-3 rounded-xl border border-arena-border bg-arena-canvas/70 p-4"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-sky-300">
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
                className="rounded-lg border border-arena-border bg-arena-surface px-2.5 py-2 text-xs text-white"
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
                className="rounded-lg border border-arena-border bg-arena-surface px-2.5 py-2 text-xs text-white"
              />
            </div>

            {quickKind === 'openai_compatible' ? (
              <input
                type="url"
                value={quickBaseUrl}
                onChange={(e) => setQuickBaseUrl(e.target.value)}
                placeholder="Base URL (VD: https://openrouter.ai/api/v1)"
                className="w-full rounded-lg border border-arena-border bg-arena-surface px-2.5 py-2 font-mono text-xs text-white"
              />
            ) : null}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                value={quickModel}
                onChange={(e) => setQuickModel(e.target.value)}
                placeholder="Model ID"
                className="rounded-lg border border-arena-border bg-arena-surface px-2.5 py-2 font-mono text-xs text-white"
              />
              <div className="relative">
                <KeyRound className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  value={quickApiKey}
                  onChange={(e) => setQuickApiKey(e.target.value)}
                  placeholder="Dán API Key mới..."
                  className="w-full rounded-lg border border-arena-border bg-arena-surface py-2 pl-8 pr-2.5 font-mono text-xs text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!quickApiKey.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border-b-4 border-arena-electricDark bg-arena-electric px-4 py-2.5 text-xs font-extrabold text-white transition active:translate-y-0.5 disabled:opacity-50"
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

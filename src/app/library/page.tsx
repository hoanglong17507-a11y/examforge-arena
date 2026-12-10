'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Cpu,
  KeyRound,
  Sparkles,
  Swords,
} from 'lucide-react';
import { DropzoneUploader } from '@/components/ingestion/DropzoneUploader';
import { ChunkProgressPanel } from '@/components/ingestion/ChunkProgressPanel';
import { TopicMapSelector } from '@/components/ingestion/TopicMapSelector';
import { QuotaResumeModal } from '@/components/ingestion/QuotaResumeModal';
import {
  runIngestionPipeline,
  type IngestionBatchResult,
  type IngestionProgress,
  type IngestionResumeState,
} from '@/lib/ai/ingestionPipeline';
import { getActiveProviderProfile } from '@/lib/settings/aiProviders';
import { useArena } from '@/components/providers/ArenaProvider';
import { soundEngine } from '@/lib/audio/soundEngine';

export default function LibraryPage() {
  const { hasApiKey, openSettingsModal } = useArena();

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [questionsPerChunk, setQuestionsPerChunk] = useState<number>(6);
  const [includeFeynmanChecks, setIncludeFeynmanChecks] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<IngestionProgress | null>(null);
  const [pausedResult, setPausedResult] = useState<IngestionBatchResult | null>(
    null
  );
  const [resumeState, setResumeState] = useState<IngestionResumeState | null>(
    null
  );
  const [banner, setBanner] = useState<{
    type: 'missing_key' | 'success' | 'warning' | 'error';
    title: string;
    detail: string;
  } | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const activeProfile = getActiveProviderProfile();

  const handleAddFiles = (incoming: File[]) => {
    soundEngine.playClick();
    setSelectedFiles((prev) => [...prev, ...incoming]);
    setBanner(null);
  };

  const handleRemoveFile = (index: number) => {
    soundEngine.playClick();
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const executeIngestion = async (resumeFrom?: IngestionResumeState) => {
    if (!resumeFrom && selectedFiles.length === 0) return;

    if (!hasApiKey) {
      soundEngine.playWrong();
      setBanner({
        type: 'missing_key',
        title: 'Chưa cấu hình API AI (BYOK)',
        detail:
          'Vui lòng nhập Gemini hoặc OpenAI-Compatible API Key để đọc hiểu PDF/ảnh đa phương thức. Bạn vẫn có thể vào Sảnh Đấu dùng ngay Bộ Đề Demo 24 câu miễn phí!',
      });
      return;
    }

    soundEngine.playPowerUp();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsProcessing(true);
    setPausedResult(null);
    setBanner(null);

    const result = await runIngestionPipeline({
      files: resumeFrom ? resumeFrom.remainingFiles : selectedFiles,
      config: {
        questionsPerChunk,
        includeFeynmanChecks,
      },
      resumeState: resumeFrom,
      signal: controller.signal,
      onProgress: (p) => setProgress(p),
    });

    setIsProcessing(false);
    setProgress(null);
    abortControllerRef.current = null;

    if (result.status === 'missing_key') {
      setBanner({
        type: 'missing_key',
        title: 'Chưa cấu hình API AI (BYOK)',
        detail:
          'Hãy nhập Gemini hoặc OpenAI-Compatible Key trong Cài đặt để bắt đầu bóc tách tài liệu mới.',
      });
      return;
    }

    if (result.status === 'quota_paused') {
      soundEngine.playWrong();
      setResumeState(result.resumeState ?? null);
      setPausedResult(result);
      setBanner({
        type: 'warning',
        title: `Đã tạm dừng do hạn mức API — Bảo toàn ${result.totalQuestionsCreated} câu hỏi`,
        detail:
          result.quotaError?.message ??
          'Đổi sang API Key khác trong Key Pool và bấm Tiếp tục để chạy tiếp đúng trang đang dở.',
      });
      return;
    }

    if (result.status === 'completed') {
      soundEngine.playCorrect(3);
      setSelectedFiles([]);
      setResumeState(null);
      setBanner({
        type: 'success',
        title: `Bóc tách hoàn tất: +${result.totalTopicsCreated} chương, +${result.totalQuestionsCreated} câu hỏi`,
        detail:
          result.warnings.length > 0
            ? result.warnings.join(' | ')
            : 'Toàn bộ câu hỏi đã vượt qua kiểm tra Zod + KaTeX Sanitizer và lưu vào IndexedDB.',
      });
    } else if (result.status === 'aborted') {
      setBanner({
        type: 'warning',
        title: 'Đã dừng quá trình bóc tách',
        detail: `Các phần đã xử lý trước đó (${result.totalTopicsCreated} chương, ${result.totalQuestionsCreated} câu) vẫn được giữ an toàn trong IndexedDB.`,
      });
    } else {
      soundEngine.playWrong();
      setBanner({
        type: 'error',
        title: 'Lỗi khi gọi AI Provider',
        detail:
          result.errorMessage ??
          'Không thể hoàn tất quá trình bóc tách. Vui lòng kiểm tra lại API Key hoặc Base URL.',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl border border-arena-border bg-arena-surface p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-arena-electric/15 text-arena-electric">
              <BookOpen className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-white sm:text-2xl">
                Thư Viện Tài Liệu &amp; Smart Study Ingestion
              </h1>
              <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
                Cắt thông minh PDF dài ~100 trang theo cụm 10 trang gối đầu 1
                trang (giữ nguyên hình vẽ/công thức) cho Gemini hoặc Vision API.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openSettingsModal('api')}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
              hasApiKey
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-200'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            {hasApiKey ? `${activeProfile.label}` : 'Đang ở Demo Mode'}
          </button>
        </div>
      </section>

      {/* Ingestion Studio */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-arena-border bg-arena-surface p-5 lg:col-span-7">
          <h2 className="mb-3 text-base font-bold text-white">
            1. Nạp Tài Liệu Đa Phương Thức
          </h2>
          <DropzoneUploader
            selectedFiles={selectedFiles}
            disabled={isProcessing}
            onAddFiles={handleAddFiles}
            onRemoveFile={handleRemoveFile}
            onClearFiles={() => setSelectedFiles([])}
          />
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-arena-border bg-arena-surface p-5 lg:col-span-5">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Cpu className="h-5 w-5 text-arena-amber" />
              <h2 className="text-base font-bold text-white">
                2. Cấu Hình Bóc Tách &amp; Sinh Đề
              </h2>
            </div>

            <div className="rounded-xl border border-arena-border bg-arena-canvas/70 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Cổng AI đang kích hoạt:</span>
                <button
                  type="button"
                  onClick={() => openSettingsModal('api')}
                  className="font-bold text-sky-300 hover:underline"
                >
                  Đổi API / Key Pool
                </button>
              </div>
              <div className="mt-1 font-bold text-white">
                {activeProfile.label}
              </div>
              <div className="font-mono text-[11px] text-slate-400">
                {activeProfile.kind === 'gemini_native'
                  ? 'Gemini Native PDF/Vision'
                  : `${activeProfile.baseUrl} (Vision PNG)`}{' '}
                · {activeProfile.model}
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-slate-300">
                <span>Mật độ câu hỏi / cụm trang (10 trang/cụm)</span>
                <span className="shrink-0 whitespace-nowrap font-mono text-sky-300">
                  {questionsPerChunk} câu / cụm
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={10}
                step={1}
                value={questionsPerChunk}
                disabled={isProcessing}
                onChange={(e) => setQuestionsPerChunk(Number(e.target.value))}
                className="w-full accent-arena-electric"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-arena-border bg-arena-canvas/60 p-3 text-xs">
              <input
                type="checkbox"
                checked={includeFeynmanChecks}
                disabled={isProcessing}
                onChange={(e) => setIncludeFeynmanChecks(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-arena-emerald"
              />
              <span className="text-slate-200">
                <strong>Kèm câu hỏi &quot;Hiểu Bản Chất&quot; (Feynman Check):</strong>{' '}
                Chèn câu định tính về xu hướng biến thiên khi tham số thay đổi.
              </span>
            </label>
          </div>

          <div className="mt-5 space-y-2">
            <button
              type="button"
              disabled={selectedFiles.length === 0 || isProcessing}
              onClick={() => void executeIngestion()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border-b-4 border-arena-emeraldDark bg-arena-emerald px-4 py-3 text-sm font-extrabold text-arena-canvas transition hover:brightness-105 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {isProcessing
                ? 'Đang bóc tách đa phương thức...'
                : `Bóc Tách & Sinh Đề (${selectedFiles.length} tệp)`}
            </button>
            {resumeState ? (
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => void executeIngestion(resumeState)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs font-extrabold text-amber-200 hover:bg-amber-500/25"
              >
                Tiếp tục xử lý từ điểm tạm dừng
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Progress Panel */}
      {isProcessing && progress ? (
        <ChunkProgressPanel
          progress={progress}
          onAbort={() => abortControllerRef.current?.abort()}
        />
      ) : null}

      {/* Feedback Banner */}
      {banner ? (
        <div
          className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${
            banner.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
              : banner.type === 'missing_key' || banner.type === 'warning'
                ? 'border-amber-500/45 bg-amber-500/15 text-amber-100'
                : 'border-rose-500/45 bg-rose-500/15 text-rose-100'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {banner.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            )}
            <div>
              <p className="text-sm font-bold">{banner.title}</p>
              <p className="mt-0.5 text-xs opacity-90">{banner.detail}</p>
            </div>
          </div>

          {banner.type === 'missing_key' ? (
            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                type="button"
                onClick={() => openSettingsModal('api')}
                className="inline-flex items-center gap-1.5 rounded-xl border-b-4 border-arena-amberDark bg-arena-amber px-3.5 py-2 text-xs font-extrabold text-arena-canvas"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Mở Cài đặt Key
              </button>
              <Link
                href="/lobby"
                className="inline-flex items-center gap-1.5 rounded-xl border border-arena-border bg-arena-surface px-3.5 py-2 text-xs font-bold text-white hover:border-arena-electric"
              >
                <Swords className="h-3.5 w-3.5" />
                Chơi Demo ngay
              </Link>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Topic Map */}
      <TopicMapSelector />

      <QuotaResumeModal
        isOpen={Boolean(pausedResult)}
        pausedResult={pausedResult}
        onResume={() => {
          if (resumeState) {
            void executeIngestion(resumeState);
          }
        }}
        onClose={() => setPausedResult(null)}
      />
    </div>
  );
}

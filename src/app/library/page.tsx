'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Cpu,
  FileJson2,
  KeyRound,
  Play,
  RotateCcw,
  Sparkles,
  Swords,
} from 'lucide-react';
import { DropzoneUploader } from '@/components/ingestion/DropzoneUploader';
import { ChunkProgressPanel } from '@/components/ingestion/ChunkProgressPanel';
import { TopicMapSelector } from '@/components/ingestion/TopicMapSelector';
import { GenerationOrderControls } from '@/components/ingestion/GenerationOrderControls';
import { CourseSwitcherBar } from '@/components/courses/CourseSwitcherBar';
import { db } from '@/lib/db/dexie';
import { useSafeLiveQuery } from '@/lib/db/hooks';
import {
  ALL_COURSES_ID,
  getActiveCourses,
  UNASSIGNED_COURSE_ID,
} from '@/lib/engine/courseManager';

const QuotaResumeModal = dynamic(
  () =>
    import('@/components/ingestion/QuotaResumeModal').then(
      (m) => m.QuotaResumeModal
    ),
  { ssr: false }
);

const PrebuiltQuestionImporter = dynamic(
  () =>
    import('@/components/ingestion/PrebuiltQuestionImporter').then(
      (m) => m.PrebuiltQuestionImporter
    ),
  { ssr: false }
);
import {
  getIncompleteDocumentInfo,
  resumeDocumentFromDb,
  runIngestionPipeline,
  type IngestionBatchResult,
  type IngestionProgress,
  type IngestionResumeState,
} from '@/lib/ai/ingestionPipeline';
import type { GenerationDifficultyPreset } from '@/lib/ai/generationOrder';
import { MAX_CLOUD_FILE_BYTES } from '@/lib/cloud/syncEngine';
import { hasAnyConfiguredProvider } from '@/lib/settings/aiProviders';
import { useArena } from '@/components/providers/ArenaProvider';
import { soundEngine } from '@/lib/audio/soundEngine';
import type { DocumentRecord } from '@/types/arena';

export default function LibraryPage() {
  const {
    activeCourseId,
    hasApiKey,
    activeProvider: activeProfile,
    openSettingsModal,
  } = useArena();

  const userStats = useSafeLiveQuery(
    () => db.userStats.get('singleton'),
    [],
    undefined
  );
  const allDocsForRecovery = useSafeLiveQuery(
    () => db.documents.orderBy('createdAt').reverse().toArray(),
    [],
    []
  );
  const courses = useMemo(() => getActiveCourses(userStats), [userStats]);
  const incompleteDocs = useMemo(
    () =>
      allDocsForRecovery
        .map((doc) => ({ doc, info: getIncompleteDocumentInfo(doc) }))
        .filter((item) => item.info.isIncomplete),
    [allDocsForRecovery]
  );

  const [activeStudioTab, setActiveStudioTab] = useState<'ai' | 'prebuilt'>(
    'ai'
  );
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [questionsPerChunk, setQuestionsPerChunk] = useState<number>(6);
  const [includeFeynmanChecks, setIncludeFeynmanChecks] = useState<boolean>(true);
  const [difficultyPreset, setDifficultyPreset] =
    useState<GenerationDifficultyPreset>('concept_core');
  const [customOrder, setCustomOrder] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<IngestionProgress | null>(null);
  const [pausedResult, setPausedResult] = useState<IngestionBatchResult | null>(
    null
  );
  const [resumeState, setResumeState] = useState<IngestionResumeState | null>(
    null
  );
  const [pausedLabel, setPausedLabel] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    type: 'missing_key' | 'success' | 'warning' | 'error';
    title: string;
    detail: string;
  } | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  const handleAddFiles = (incoming: File[]) => {
    soundEngine.playClick();
    setSelectedFiles((prev) => [...prev, ...incoming]);
    setBanner(null);
  };

  const handleRemoveFile = (index: number) => {
    soundEngine.playClick();
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const effectiveTargetCourseId = useMemo(() => {
    if (selectedCourseId && courses.some((c) => c.id === selectedCourseId)) {
      return selectedCourseId;
    }
    if (
      activeCourseId !== ALL_COURSES_ID &&
      activeCourseId !== UNASSIGNED_COURSE_ID &&
      courses.some((c) => c.id === activeCourseId)
    ) {
      return activeCourseId;
    }
    return '';
  }, [selectedCourseId, activeCourseId, courses]);

  const handlePipelineResult = (result: IngestionBatchResult) => {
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
      setPausedLabel(
        result.quotaError?.pausedAtLabel ?? result.pausedAtLabel ?? null
      );
      setPausedResult(result.resumeState ? result : null);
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
      setPausedLabel(null);
      setPausedResult(null);
      setBanner({
        type: 'success',
        title: `Bóc tách hoàn tất: +${result.totalTopicsCreated} chương, +${result.totalQuestionsCreated} câu hỏi`,
        detail:
          result.warnings.length > 0
            ? result.warnings.join(' | ')
            : 'Toàn bộ câu hỏi đã vượt qua kiểm tra Zod + KaTeX Sanitizer và lưu vào IndexedDB.',
      });
      return;
    }

    if (result.status === 'aborted') {
      setResumeState(result.resumeState ?? null);
      setPausedLabel(result.pausedAtLabel ?? null);
      setBanner({
        type: 'warning',
        title: 'Đã tạm dừng quá trình bóc tách',
        detail: `Các phần đã xử lý trước đó (${result.totalTopicsCreated} chương, ${result.totalQuestionsCreated} câu) vẫn được giữ an toàn. Bạn có thể bấm Tiếp tục bất kỳ lúc nào.`,
      });
      return;
    }

    soundEngine.playWrong();
    if (result.resumeState) {
      setResumeState(result.resumeState);
      setPausedLabel(result.pausedAtLabel ?? null);
      setPausedResult(result);
    }
    setBanner({
      type: 'error',
      title: result.resumeState
        ? `Lỗi khi gọi AI — Đã bảo toàn ${result.totalQuestionsCreated} câu hỏi`
        : 'Lỗi khi gọi AI Provider',
      detail:
        result.errorMessage ??
        'Không thể hoàn tất quá trình bóc tách. Vui lòng kiểm tra lại API Key, Model hoặc Base URL rồi bấm Tiếp tục.',
    });
  };

  const executeIngestion = async (resumeFrom?: IngestionResumeState) => {
    if (!resumeFrom && selectedFiles.length === 0) return;

    if (!hasAnyConfiguredProvider()) {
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
        courseId: effectiveTargetCourseId || undefined,
        questionsPerChunk,
        includeFeynmanChecks,
        difficultyPreset,
        customOrder,
      },
      resumeState: resumeFrom,
      signal: controller.signal,
      onProgress: (p) => setProgress(p),
    });

    setIsProcessing(false);
    setProgress(null);
    abortControllerRef.current = null;
    handlePipelineResult(result);
  };

  const handleResumeDocumentFromDb = async (doc: DocumentRecord) => {
    if (!hasAnyConfiguredProvider()) {
      soundEngine.playWrong();
      setBanner({
        type: 'missing_key',
        title: 'Chưa cấu hình API AI (BYOK)',
        detail:
          'Vui lòng nhập Gemini hoặc OpenAI-Compatible API Key rồi bấm Tiếp tục bóc tách lại tài liệu này.',
      });
      return;
    }

    soundEngine.playPowerUp();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsProcessing(true);
    setPausedResult(null);
    setBanner(null);

    const result = await resumeDocumentFromDb({
      documentId: doc.id,
      config: {
        courseId: effectiveTargetCourseId || doc.courseId || undefined,
        questionsPerChunk,
        includeFeynmanChecks,
        difficultyPreset,
        customOrder,
      },
      signal: controller.signal,
      onProgress: (p) => setProgress(p),
    });

    setIsProcessing(false);
    setProgress(null);
    abortControllerRef.current = null;
    handlePipelineResult(result);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <CourseSwitcherBar compact />

      <section className="rounded-3xl border-2 border-[#18181B] bg-[#EFF6FF] p-5 shadow-tactile">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#2563EB] text-white shadow-tactile-sm">
              <BookOpen className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-black text-[#18181B] sm:text-2xl">
                Thư Viện Tài Liệu &amp; Smart Study Ingestion
              </h1>
              <p className="text-xs font-medium leading-relaxed text-[#3F3F46] sm:text-sm">
                Cắt thông minh PDF dài ~100 trang theo cụm 10 trang gối đầu 1
                trang (giữ nguyên hình vẽ/công thức) cho Gemini hoặc Vision API.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openSettingsModal('api')}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border-2 border-[#18181B] px-3 py-1.5 text-xs font-black shadow-tactile-sm ${
              hasApiKey
                ? 'bg-[#D1FAE5] text-[#065F46]'
                : 'bg-[#FFBE0B] text-[#18181B]'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            {hasApiKey ? `${activeProfile.label}` : 'Đang ở Demo Mode'}
          </button>
        </div>
      </section>

      {/* Mode Switcher Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setActiveStudioTab('ai');
          }}
          className={`inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] px-4 py-2.5 text-xs font-black transition sm:text-sm ${
            activeStudioTab === 'ai'
              ? 'bg-[#2563EB] text-white shadow-tactile-sm'
              : 'bg-white text-[#18181B] hover:bg-[#EFF6FF]'
          }`}
        >
          <Sparkles className="h-4 w-4" />
          Bóc Tách Bằng AI (PDF / Ảnh / MD)
        </button>
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setActiveStudioTab('prebuilt');
          }}
          className={`inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] px-4 py-2.5 text-xs font-black transition sm:text-sm ${
            activeStudioTab === 'prebuilt'
              ? 'bg-[#FFBE0B] text-[#18181B] shadow-tactile-sm'
              : 'bg-white text-[#18181B] hover:bg-[#FEF3C7]'
          }`}
        >
          <FileJson2 className="h-4 w-4" />
          Nhập Bộ Câu Hỏi Có Sẵn (0 Token)
        </button>
      </div>

      {/* Ingestion Studio OR Prebuilt Importer */}
      {activeStudioTab === 'prebuilt' ? (
        <PrebuiltQuestionImporter />
      ) : (
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-3 rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile lg:col-span-7">
            <h2 className="text-base font-black text-[#18181B]">
              1. Nạp Tài Liệu Đa Phương Thức
            </h2>
            <DropzoneUploader
              selectedFiles={selectedFiles}
              disabled={isProcessing}
              onAddFiles={handleAddFiles}
              onRemoveFile={handleRemoveFile}
              onClearFiles={() => setSelectedFiles([])}
            />
            {selectedFiles.some((f) => f.size > MAX_CLOUD_FILE_BYTES) ? (
              <div className="flex items-start gap-2 rounded-2xl border-2 border-[#18181B] bg-[#FEF3C7] p-3 text-xs font-bold text-[#92400E]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Có tệp lớn hơn 45 MB (giới hạn Supabase Free): máy vẫn bóc tách
                  và lưu cục bộ đầy đủ, nhưng chưa thể đồng bộ file gốc lên
                  Cloud.
                </span>
              </div>
            ) : null}
          </div>

          <div className="flex flex-col justify-between rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile lg:col-span-5">
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Cpu className="h-5 w-5 text-[#D97706]" />
                <h2 className="text-base font-black text-[#18181B]">
                  2. Cấu Hình Bóc Tách &amp; Sinh Đề
                </h2>
              </div>

              <div className="rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#52525B]">
                    Cổng AI đang kích hoạt:
                  </span>
                  <button
                    type="button"
                    onClick={() => openSettingsModal('api')}
                    className="font-black text-[#2563EB] hover:underline"
                  >
                    Đổi API / Key Pool
                  </button>
                </div>
                <div className="mt-1 font-black text-[#18181B]">
                  {activeProfile.label}
                </div>
                <div className="font-mono text-[11px] font-medium text-[#52525B]">
                  {activeProfile.kind === 'gemini_native'
                    ? 'Gemini Native PDF/Vision'
                    : `${activeProfile.baseUrl} (Vision PNG)`}{' '}
                  · {activeProfile.model}
                </div>
              </div>

              <GenerationOrderControls
                difficultyPreset={difficultyPreset}
                customOrder={customOrder}
                disabled={isProcessing}
                onChangePreset={setDifficultyPreset}
                onChangeCustomOrder={setCustomOrder}
              />

              {courses.length > 0 ? (
                <div>
                  <label className="mb-1 block text-xs font-extrabold text-[#18181B]">
                    Gắn tài liệu vào môn học
                  </label>
                  <select
                    value={effectiveTargetCourseId}
                    disabled={isProcessing}
                    onChange={(e) => setSelectedCourseId(e.target.value)}
                    className="w-full rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] px-3 py-2 text-xs font-bold text-[#18181B]"
                  >
                    <option value="">Chưa phân môn (gắn sau)</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-extrabold text-[#18181B]">
                  <span>Mật độ câu hỏi / cụm trang (10 trang/cụm)</span>
                  <span className="shrink-0 whitespace-nowrap font-mono font-black text-[#2563EB]">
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
                  className="w-full accent-[#2563EB]"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-3 text-xs">
                <input
                  type="checkbox"
                  checked={includeFeynmanChecks}
                  disabled={isProcessing}
                  onChange={(e) => setIncludeFeynmanChecks(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#10B981]"
                />
                <span className="font-medium text-[#18181B]">
                  <strong className="font-black">
                    Kèm câu hỏi &quot;Hiểu Bản Chất&quot; (Feynman Check):
                  </strong>{' '}
                  Chèn câu định tính về xu hướng biến thiên khi tham số thay đổi.
                </span>
              </label>
            </div>

            <div className="mt-5 space-y-2">
              {resumeState ? (
                <>
                  <button
                    type="button"
                    disabled={isProcessing}
                    data-testid="primary-resume-btn"
                    onClick={() => void executeIngestion(resumeState)}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#FFBE0B] px-4 py-3 text-sm font-black text-[#18181B] shadow-tactile transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {isProcessing
                      ? 'Đang tiếp tục bóc tách...'
                      : 'Tiếp Tục Bóc Tách Từ Điểm Đang Dở'}
                  </button>
                  {pausedLabel ? (
                    <p className="text-center text-[11px] font-bold text-[#92400E]">
                      Đang dừng tại: {pausedLabel}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => {
                      soundEngine.playClick();
                      setResumeState(null);
                      setPausedLabel(null);
                      setPausedResult(null);
                      setBanner(null);
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#D4D4D8] bg-[#FFFDF7] px-3 py-1.5 text-[11px] font-bold text-[#52525B] hover:border-[#18181B] hover:text-[#18181B] disabled:opacity-50"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Hủy tiến độ dở để nạp lại từ đầu
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={selectedFiles.length === 0 || isProcessing}
                  onClick={() => void executeIngestion()}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#10B981] px-4 py-3 text-sm font-black text-[#18181B] shadow-tactile transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" />
                  {isProcessing
                    ? 'Đang bóc tách đa phương thức...'
                    : `Bóc Tách & Sinh Đề (${selectedFiles.length} tệp)`}
                </button>
              )}
            </div>
          </div>
        </section>
      )}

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
          className={`flex flex-col justify-between gap-3 rounded-3xl border-2 border-[#18181B] p-4 shadow-tactile-sm sm:flex-row sm:items-center ${
            banner.type === 'success'
              ? 'bg-[#D1FAE5] text-[#065F46]'
              : banner.type === 'missing_key' || banner.type === 'warning'
                ? 'bg-[#FEF3C7] text-[#92400E]'
                : 'bg-[#FFE4E6] text-[#9F1239]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {banner.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#059669]" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]" />
            )}
            <div>
              <p className="text-sm font-black">{banner.title}</p>
              <p className="mt-0.5 text-xs font-medium opacity-95">{banner.detail}</p>
            </div>
          </div>

          {banner.type === 'missing_key' ? (
            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                type="button"
                onClick={() => openSettingsModal('api')}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#FFBE0B] px-3.5 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Mở Cài đặt Key
              </button>
              <Link
                href="/lobby"
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-white px-3.5 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm hover:bg-[#EFF6FF]"
              >
                <Swords className="h-3.5 w-3.5" />
                Chơi Demo ngay
              </Link>
            </div>
          ) : resumeState && !isProcessing ? (
            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                type="button"
                onClick={() => openSettingsModal('api')}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-white px-3.5 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm hover:bg-[#EFF6FF]"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Đổi API / Quét Model
              </button>
              <button
                type="button"
                data-testid="banner-resume-btn"
                onClick={() => void executeIngestion(resumeState)}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#10B981] px-3.5 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm hover:brightness-105"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Tiếp tục từ điểm đang dở
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Persistent Incomplete Documents Recovery Strip (survives F5 / navigation) */}
      {incompleteDocs.length > 0 && !isProcessing ? (
        <section
          data-testid="incomplete-docs-strip"
          className="space-y-2.5 rounded-3xl border-2 border-[#18181B] bg-[#FEF9C3] p-4 shadow-tactile-sm"
        >
          <div className="flex items-center gap-2 text-sm font-black text-[#854D0E]">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" />
            Tài liệu đang bóc tách dở ({incompleteDocs.length}) — Bấm để chạy tiếp không làm lại từ đầu
          </div>
          <div className="space-y-2">
            {incompleteDocs.map(({ doc, info }) => (
              <div
                key={doc.id}
                className="flex flex-col justify-between gap-2.5 rounded-2xl border-2 border-[#18181B] bg-white p-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-black text-[#18181B] sm:text-sm">
                    {doc.title}
                  </div>
                  <div className="text-[11px] font-bold text-[#92400E]">
                    Đã xong {info.completedCount}/{info.totalCount} cụm
                    {info.nextChunkLabel
                      ? ` · Tiếp theo: ${info.nextChunkLabel}`
                      : ''}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => openSettingsModal('api')}
                    className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] px-3 py-1.5 text-xs font-black text-[#18181B] hover:bg-[#EFF6FF]"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Đổi API
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResumeDocumentFromDb(doc)}
                    className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#10B981] px-3 py-1.5 text-xs font-black text-[#18181B] shadow-tactile-sm hover:brightness-105"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Tiếp tục bóc tách
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Topic Map */}
      <TopicMapSelector
        onResumeDocument={(doc) => void handleResumeDocumentFromDb(doc)}
        isResumingBusy={isProcessing}
      />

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

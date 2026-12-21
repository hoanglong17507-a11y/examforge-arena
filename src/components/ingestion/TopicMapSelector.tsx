'use client';

import React, { useDeferredValue, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSafeLiveQuery } from '@/lib/db/hooks';
import {
  BookOpen,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Cloud,
  FileText,
  HardDrive,
  Loader2,
  Play,
  PlusCircle,
  Search,
  Sparkles,
  Square,
  Swords,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '@/lib/db/dexie';
import {
  deleteDocumentCascade,
  generateMoreQuestionsForChunk,
  getIncompleteDocumentInfo,
} from '@/lib/ai/ingestionPipeline';
import { GenerationOrderControls } from '@/components/ingestion/GenerationOrderControls';
import { AcademicMarkdown } from '@/components/academic/AcademicMarkdown';
import {
  ALL_COURSES_ID,
  assignDocumentToCourse,
  filterScopeByCourse,
  getActiveCourses,
} from '@/lib/engine/courseManager';
import { useArena } from '@/components/providers/ArenaProvider';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { soundEngine } from '@/lib/audio/soundEngine';
import type { GenerationDifficultyPreset } from '@/lib/ai/generationOrder';
import type { DocumentRecord, TopicPriorityTag } from '@/types/arena';

const PRIORITY_META: Record<
  TopicPriorityTag,
  { label: string; className: string }
> = {
  core: {
    label: 'Cốt lõi',
    className: 'border-[#18181B] bg-[#EDE9FE] text-[#5B21B6]',
  },
  high_yield: {
    label: 'Hay ra thi',
    className: 'border-[#18181B] bg-[#FEF3C7] text-[#92400E]',
  },
  trap_heavy: {
    label: 'Bẫy dễ sai',
    className: 'border-[#18181B] bg-[#FFE4E6] text-[#BE123C]',
  },
};

interface TopicMapSelectorProps {
  onResumeDocument?: (doc: DocumentRecord) => void;
  isResumingBusy?: boolean;
}

export function TopicMapSelector({
  onResumeDocument,
  isResumingBusy = false,
}: TopicMapSelectorProps = {}) {
  const router = useRouter();
  const { activeCourseId, setActiveCourseId } = useArena();
  const userStats = useSafeLiveQuery(
    () => db.userStats.get('singleton'),
    [],
    undefined
  );
  const allDocuments = useSafeLiveQuery(
    () => db.documents.orderBy('createdAt').reverse().toArray(),
    [],
    []
  );
  const allTopics = useSafeLiveQuery(
    () => db.topics.orderBy('orderIndex').toArray(),
    [],
    []
  );
  const allQuestionsRaw = useSafeLiveQuery(
    () => db.questions.toArray(),
    [],
    []
  );
  const allQuestions = useMemo(
    () => allQuestionsRaw.filter((q) => !q.parentQuestionId),
    [allQuestionsRaw]
  );

  const courses = useMemo(() => getActiveCourses(userStats), [userStats]);
  const courseMap = useMemo(
    () => new Map(courses.map((c) => [c.id, c])),
    [courses]
  );
  const scoped = useMemo(
    () =>
      filterScopeByCourse({
        activeCourseId,
        courses,
        documents: allDocuments,
        topics: allTopics,
        questions: allQuestions,
        mistakes: [],
      }),
    [activeCourseId, courses, allDocuments, allTopics, allQuestions]
  );
  const documents = scoped.documents;
  const topics = scoped.topics;
  const questions = scoped.questions;

  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([]);
  const [docSearch, setDocSearch] = useState('');
  const deferredDocSearch = useDeferredValue(docSearch);
  const [collapsedDocIds, setCollapsedDocIds] = useState<Record<string, boolean>>(
    {}
  );
  const [allExpandedOverride, setAllExpandedOverride] = useState<
    boolean | null
  >(null);
  const [chunkActionState, setChunkActionState] = useState<{
    busyKey: string | null;
    message: string | null;
    isError?: boolean;
  }>({ busyKey: null, message: null });

  const [generateModal, setGenerateModal] = useState<{
    doc: DocumentRecord;
    startPage: number;
    endPage: number;
    targetTopicId: string;
    count: number;
    difficultyPreset: GenerationDifficultyPreset;
    customOrder: string;
  } | null>(null);

  useEscapeKey(
    Boolean(generateModal) && !chunkActionState.busyKey,
    () => setGenerateModal(null)
  );

  const filteredDocuments = useMemo(() => {
    const q = deferredDocSearch.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(
      (doc) =>
        doc.title.toLowerCase().includes(q) ||
        topics.some(
          (t) => t.documentId === doc.id && t.title.toLowerCase().includes(q)
        )
    );
  }, [documents, topics, deferredDocSearch]);

  const questionCountByTopic = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of questions) {
      map.set(q.topicId, (map.get(q.topicId) ?? 0) + 1);
    }
    return map;
  }, [questions]);

  const questionCountByDoc = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of questions) {
      map.set(q.documentId, (map.get(q.documentId) ?? 0) + 1);
    }
    return map;
  }, [questions]);

  const toggleTopic = (topicId: string) => {
    soundEngine.playClick();
    setSelectedTopicIds((prev) =>
      prev.includes(topicId)
        ? prev.filter((id) => id !== topicId)
        : [...prev, topicId]
    );
  };

  const selectByTag = (tag: TopicPriorityTag | 'all') => {
    soundEngine.playClick();
    if (tag === 'all') {
      setSelectedTopicIds(topics.map((t) => t.id));
      return;
    }
    setSelectedTopicIds(
      topics.filter((t) => t.priorityTag === tag).map((t) => t.id)
    );
  };

  const handleLaunchLobby = () => {
    soundEngine.playPowerUp();
    const ids =
      selectedTopicIds.length > 0 ? selectedTopicIds : topics.map((t) => t.id);
    const query = ids.length > 0 ? `?topics=${encodeURIComponent(ids.join(','))}` : '';
    router.push(`/lobby${query}`);
  };

  const handleDeleteDocument = async (docId: string, title: string) => {
    soundEngine.playClick();
    await deleteDocumentCascade(docId);
    setSelectedTopicIds((prev) =>
      prev.filter(
        (tid) => !topics.some((t) => t.id === tid && t.documentId === docId)
      )
    );
    void title;
  };

  const openGenerateModal = (
    doc: DocumentRecord,
    startPage = 1,
    endPage = Math.min(10, Math.max(1, doc.pageCount)),
    targetTopicId = ''
  ) => {
    soundEngine.playClick();
    setChunkActionState((prev) => ({ ...prev, message: null, isError: false }));
    setGenerateModal({
      doc,
      startPage,
      endPage,
      targetTopicId,
      count: 6,
      difficultyPreset: 'balanced',
      customOrder: '',
    });
  };

  const handleConfirmGenerateMore = async () => {
    if (!generateModal) return;
    const {
      doc,
      startPage,
      endPage,
      targetTopicId,
      count,
      difficultyPreset,
      customOrder,
    } = generateModal;
    const key = `${doc.id}:${startPage}-${endPage}`;
    setChunkActionState({
      busyKey: key,
      message: 'Đang chuẩn bị tài liệu & gọi AI...',
      isError: false,
    });
    try {
      const res = await generateMoreQuestionsForChunk({
        documentId: doc.id,
        startPage,
        endPage,
        targetTopicId: targetTopicId || undefined,
        count,
        difficultyPreset,
        customOrder,
        onStatus: (msg) =>
          setChunkActionState({ busyKey: key, message: msg, isError: false }),
      });
      soundEngine.playCorrect(2);
      setChunkActionState({ busyKey: null, message: res.message, isError: false });
      setGenerateModal(null);
    } catch (err) {
      soundEngine.playWrong();
      setChunkActionState({
        busyKey: null,
        isError: true,
        message:
          err instanceof Error
            ? err.message
            : 'Không thể sinh thêm câu hỏi từ tài liệu này.',
      });
    }
  };

  return (
    <section className="space-y-4 rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-black text-[#18181B]">
              Bản Đồ Chương Mục &amp; Tài Liệu Đã Nạp ({documents.length} tài
              liệu · {topics.length} chương)
            </h2>
            {scoped.isFiltered ? (
              <button
                type="button"
                onClick={() => setActiveCourseId(ALL_COURSES_ID)}
                className="rounded-full border border-[#18181B] bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-black text-[#92400E] hover:brightness-95"
              >
                Đang lọc theo môn · Hiện tất cả ({allDocuments.length})
              </button>
            ) : null}
          </div>
          <p className="text-xs font-medium text-[#52525B]">
            Tick chọn 1 hoặc trộn nhiều chương để đưa vào Sảnh Đấu (hoặc để
            trống để chọn tất cả)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[170px] flex-1 sm:flex-none">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#52525B]" />
            <input
              type="text"
              value={docSearch}
              onChange={(e) => setDocSearch(e.target.value)}
              placeholder="Tìm tài liệu, chương..."
              data-testid="library-doc-search"
              className="w-full rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] py-1.5 pl-8 pr-2.5 text-xs font-semibold text-[#18181B] placeholder-[#71717A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>
          {documents.length > 2 ? (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                const expandAll = allExpandedOverride !== true;
                setAllExpandedOverride(expandAll);
                setCollapsedDocIds({});
              }}
              className="rounded-xl border-2 border-[#18181B] bg-white px-2.5 py-1.5 text-xs font-extrabold text-[#18181B] hover:bg-[#F4F4F5]"
            >
              {allExpandedOverride === true ? 'Thu gọn hết' : 'Mở hết file'}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => selectByTag('all')}
            className="rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] px-2.5 py-1.5 text-xs font-extrabold text-[#18181B] hover:bg-[#EFF6FF]"
          >
            Chọn tất cả
          </button>
          <button
            type="button"
            onClick={() => selectByTag('high_yield')}
            className="rounded-xl border-2 border-[#18181B] bg-[#FEF3C7] px-2.5 py-1.5 text-xs font-extrabold text-[#92400E] hover:brightness-95"
          >
            Chỉ Hay ra thi
          </button>
          <button
            type="button"
            onClick={() => selectByTag('trap_heavy')}
            className="rounded-xl border-2 border-[#18181B] bg-[#FFE4E6] px-2.5 py-1.5 text-xs font-extrabold text-[#BE123C] hover:brightness-95"
          >
            Chỉ Bẫy dễ sai
          </button>
          <button
            type="button"
            onClick={handleLaunchLobby}
            disabled={topics.length === 0}
            className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#2563EB] px-4 py-2 text-xs font-black text-white shadow-tactile-sm transition hover:brightness-105 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50"
          >
            <Swords className="h-4 w-4" />
            Đưa {selectedTopicIds.length > 0 ? selectedTopicIds.length : topics.length}{' '}
            chương vào Sảnh Đấu
          </button>
        </div>
      </div>

      {chunkActionState.message && !generateModal ? (
        <div
          className={`rounded-2xl border-2 border-[#18181B] px-3.5 py-2.5 text-xs font-bold ${
            chunkActionState.isError
              ? 'bg-[#FFE4E6] text-[#9F1239]'
              : 'bg-[#D1FAE5] text-[#065F46]'
          }`}
        >
          {chunkActionState.message}
        </div>
      ) : null}

      {filteredDocuments.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-[#D4D4D8] bg-[#FFFDF7] p-8 text-center text-sm font-medium text-[#52525B]">
          {documents.length === 0
            ? 'Chưa có tài liệu nào. Hãy kéo-thả tệp ở trên hoặc nạp lại Bộ đề Demo trong Cài đặt.'
            : 'Không tìm thấy tài liệu hoặc chương khớp từ khóa.'}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredDocuments.map((doc, docIdx) => {
            const docTopics = topics.filter((t) => t.documentId === doc.id);
            const docQCount = questionCountByDoc.get(doc.id) ?? 0;
            const incompleteInfo = getIncompleteDocumentInfo(doc);
            const isCollapsed =
              collapsedDocIds[doc.id] !== undefined
                ? collapsedDocIds[doc.id]
                : allExpandedOverride !== null
                  ? !allExpandedOverride
                  : docIdx >= 2;

            return (
              <div
                key={doc.id}
                className="rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4 shadow-tactile-sm"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-lg border border-[#18181B] bg-[#EFF6FF] px-2 py-0.5 font-mono text-[11px] font-black uppercase text-[#1D4ED8]">
                        <FileText className="h-3 w-3" />
                        {doc.fileType}
                      </span>
                      <span className="rounded-lg border border-[#18181B] bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
                        {doc.pageCount} trang/phần · {docTopics.length} chương ·{' '}
                        {docQCount} câu hỏi
                      </span>
                      {doc.fileType !== 'demo' ? (
                        doc.cloudFileStatus === 'uploading' ? (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-[#18181B] bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-black text-[#92400E]">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Đang tải file lên Cloud...
                          </span>
                        ) : doc.cloudFileStatus === 'synced' ||
                          doc.storagePath ? (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-[#18181B] bg-[#D1FAE5] px-2 py-0.5 text-[10px] font-black text-[#065F46]">
                            <Cloud className="h-3 w-3" />
                            Đã lưu Cloud
                          </span>
                        ) : doc.cloudFileStatus === 'too_large' ? (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-[#18181B] bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-black text-[#92400E]">
                            <HardDrive className="h-3 w-3" />
                            Chỉ lưu cục bộ (&gt;45MB)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-[#D4D4D8] bg-white px-2 py-0.5 text-[10px] font-bold text-[#52525B]">
                            <HardDrive className="h-3 w-3" />
                            Lưu cục bộ
                          </span>
                        )
                      ) : null}
                      {doc.status === 'processing' ? (
                        <span className="rounded-lg border border-[#18181B] bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-black text-[#92400E]">
                          Đang bóc tách ({doc.processedChunks}/{doc.totalChunks})
                        </span>
                      ) : incompleteInfo.isIncomplete ? (
                        <span className="rounded-lg border border-[#18181B] bg-[#FFE4E6] px-2 py-0.5 text-[11px] font-black text-[#BE123C]">
                          Chưa xong ({incompleteInfo.completedCount}/{incompleteInfo.totalCount} cụm)
                        </span>
                      ) : null}
                      {courses.length > 0 ? (
                        <select
                          aria-label={`Chọn môn cho ${doc.title}`}
                          value={
                            doc.courseId && courseMap.has(doc.courseId)
                              ? doc.courseId
                              : ''
                          }
                          onChange={(e) => {
                            soundEngine.playClick();
                            void assignDocumentToCourse(
                              doc.id,
                              e.target.value || null
                            );
                          }}
                          className="rounded-lg border border-[#18181B] bg-white px-2 py-0.5 text-[11px] font-black text-[#18181B]"
                        >
                          <option value="">Chưa phân môn</option>
                          {courses.map((c) => (
                            <option key={c.id} value={c.id}>
                              Môn: {c.name}
                            </option>
                          ))}
                        </select>
                      ) : null}
                    </div>
                    <h3 className="text-base font-black text-[#18181B]">
                      {doc.title}
                    </h3>
                    <p className="text-xs font-medium leading-relaxed text-[#52525B]">
                      {doc.summary}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {incompleteInfo.isIncomplete && onResumeDocument ? (
                      <button
                        type="button"
                        disabled={isResumingBusy}
                        data-testid="doc-resume-btn"
                        onClick={() => onResumeDocument(doc)}
                        className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#FFBE0B] px-2.5 py-1.5 text-[11px] font-black text-[#18181B] shadow-tactile-sm hover:brightness-105 disabled:opacity-50"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        Tiếp tục bóc tách
                      </button>
                    ) : null}
                    {doc.fileType !== 'demo' ? (
                      <button
                        type="button"
                        onClick={() => openGenerateModal(doc)}
                        className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#D1FAE5] px-2.5 py-1.5 text-[11px] font-black text-[#065F46] hover:brightness-95"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Sinh thêm câu hỏi
                      </button>
                    ) : null}
                    {doc.fileType !== 'demo' ? (
                      <button
                        type="button"
                        onClick={() => void handleDeleteDocument(doc.id, doc.title)}
                        aria-label={`Xóa tài liệu ${doc.title}`}
                        className="rounded-xl border-2 border-[#18181B] bg-[#FFE4E6] p-2 text-[#BE123C] hover:brightness-95"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedDocIds((prev) => ({
                          ...prev,
                          [doc.id]: !isCollapsed,
                        }))
                      }
                      aria-label={
                        isCollapsed ? 'Mở rộng chương mục' : 'Thu gọn chương mục'
                      }
                      className="rounded-xl border-2 border-[#18181B] bg-white p-2 text-[#18181B] hover:bg-[#F4F4F5]"
                    >
                      {isCollapsed ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronUp className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {!isCollapsed ? (
                  <div className="mt-4 space-y-3">
                    {doc.fileType === 'pdf' &&
                    doc.chunkRanges &&
                    doc.chunkRanges.length > 0 ? (
                      <div className="rounded-2xl border-2 border-[#18181B] bg-white p-3">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-black text-[#2563EB]">
                            Cụm trang PDF (gối đầu 1 trang · bấm để sinh thêm câu)
                          </span>
                          {chunkActionState.message ? (
                            <span className="text-[11px] font-bold text-[#059669]">
                              {chunkActionState.message}
                            </span>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {doc.chunkRanges.map((range, idx) => {
                            const busyKey = `${doc.id}:${range.startPage}-${range.endPage}`;
                            const isBusy = chunkActionState.busyKey === busyKey;
                            return (
                              <button
                                key={idx}
                                type="button"
                                disabled={Boolean(chunkActionState.busyKey)}
                                onClick={() =>
                                  openGenerateModal(
                                    doc,
                                    range.startPage,
                                    range.endPage
                                  )
                                }
                                className={`inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] px-2.5 py-1 text-[11px] font-extrabold text-[#18181B] hover:brightness-95 disabled:opacity-60 ${
                                  range.completed
                                    ? 'bg-[#ECFDF5]'
                                    : 'bg-[#FEF3C7]'
                                }`}
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : range.completed ? (
                                  <CheckCircle2 className="h-3 w-3 text-[#059669]" />
                                ) : (
                                  <PlusCircle className="h-3 w-3 text-[#D97706]" />
                                )}
                                {range.completed
                                  ? `Sinh thêm · Tr.${range.startPage}–${range.endPage}`
                                  : `Chưa xong · Tr.${range.startPage}–${range.endPage}`}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                      {docTopics.map((topic) => {
                        const checked = selectedTopicIds.includes(topic.id);
                        const badge = PRIORITY_META[topic.priorityTag];
                        const qCount = questionCountByTopic.get(topic.id) ?? 0;

                        return (
                          <div
                            key={topic.id}
                            onClick={() => toggleTopic(topic.id)}
                            role="checkbox"
                            aria-checked={checked}
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                toggleTopic(topic.id);
                              }
                            }}
                            className={`cursor-pointer rounded-2xl border-2 p-3.5 transition ${
                              checked
                                ? 'border-[#18181B] bg-[#EFF6FF] shadow-tactile-sm'
                                : 'border-[#D4D4D8] bg-white hover:border-[#18181B]'
                            }`}
                          >
                            <div className="mb-2 flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2">
                                {checked ? (
                                  <CheckSquare className="h-4 w-4 shrink-0 text-[#2563EB]" />
                                ) : (
                                  <Square className="h-4 w-4 shrink-0 text-[#71717A]" />
                                )}
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${badge.className}`}
                                >
                                  {badge.label}
                                </span>
                              </div>
                              <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#52525B]">
                                <BookOpen className="h-3.5 w-3.5" />
                                {qCount} câu
                              </span>
                            </div>

                            <h4 className="text-sm font-extrabold text-[#18181B]">
                              {topic.title}
                            </h4>
                            <p className="mt-1 text-xs font-medium text-[#52525B]">
                              {topic.summary}
                            </p>

                            {topic.keyFormulasLatex.length > 0 ? (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="mt-2.5 space-y-1 rounded-xl border border-[#D4D4D8] bg-[#FFFDF7] p-2.5 text-xs"
                              >
                                <div className="text-[10px] font-black uppercase tracking-wider text-[#2563EB]">
                                  Công thức trọng tâm
                                </div>
                                {topic.keyFormulasLatex
                                  .slice(0, 2)
                                  .map((formula, idx) => (
                                    <AcademicMarkdown
                                      key={idx}
                                      content={`$$${formula}$$`}
                                      showWarningBadge={false}
                                    />
                                  ))}
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal cấu hình "Sinh thêm câu hỏi" kèm Order Prompt */}
      {generateModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/65 p-3 backdrop-blur-sm sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Cấu hình sinh thêm câu hỏi"
        >
          <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border-2 border-[#18181B] bg-[#FFFDF7] shadow-2xl">
            <div className="flex items-center justify-between border-b-2 border-[#18181B] bg-white px-4 py-3">
              <div className="min-w-0 pr-2">
                <h3 className="truncate text-sm font-black text-[#18181B] sm:text-base">
                  Sinh thêm câu hỏi · {generateModal.doc.title}
                </h3>
                <p className="text-[11px] font-medium text-[#52525B]">
                  {generateModal.doc.fileType === 'pdf'
                    ? `Phạm vi: Trang ${generateModal.startPage}–${generateModal.endPage}`
                    : `Tài liệu ${generateModal.doc.fileType.toUpperCase()}`}
                  {generateModal.doc.storagePath
                    ? ' · Tự động tải file gốc từ Cloud nếu máy chưa có cache'
                    : ''}
                </p>
              </div>
              <button
                type="button"
                disabled={Boolean(chunkActionState.busyKey)}
                onClick={() => setGenerateModal(null)}
                aria-label="Đóng hộp thoại sinh thêm câu hỏi"
                className="rounded-xl border-2 border-[#18181B] bg-white p-1.5 text-[#18181B] hover:bg-[#F4F4F5] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {(() => {
                const modalDocTopics = topics.filter(
                  (t) => t.documentId === generateModal.doc.id
                );
                return (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-black text-[#18181B]">
                        Chương mục tiêu
                      </label>
                      <select
                        value={generateModal.targetTopicId}
                        disabled={Boolean(chunkActionState.busyKey)}
                        onChange={(e) =>
                          setGenerateModal((prev) =>
                            prev ? { ...prev, targetTopicId: e.target.value } : prev
                          )
                        }
                        className="w-full rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs font-bold text-[#18181B]"
                      >
                        <option value="">Toàn bộ chương của tài liệu</option>
                        {modalDocTopics.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-black text-[#18181B]">
                        Số câu muốn sinh thêm
                      </label>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[5, 6, 8, 10].map((num) => (
                          <button
                            key={num}
                            type="button"
                            disabled={Boolean(chunkActionState.busyKey)}
                            onClick={() =>
                              setGenerateModal((prev) =>
                                prev ? { ...prev, count: num } : prev
                              )
                            }
                            className={`rounded-xl border-2 border-[#18181B] py-2 font-mono text-xs font-black ${
                              generateModal.count === num
                                ? 'bg-[#2563EB] text-white'
                                : 'bg-white text-[#18181B]'
                            }`}
                          >
                            {num}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()}

              <GenerationOrderControls
                compact
                difficultyPreset={generateModal.difficultyPreset}
                customOrder={generateModal.customOrder}
                disabled={Boolean(chunkActionState.busyKey)}
                onChangePreset={(preset) =>
                  setGenerateModal((prev) =>
                    prev ? { ...prev, difficultyPreset: preset } : prev
                  )
                }
                onChangeCustomOrder={(order) =>
                  setGenerateModal((prev) =>
                    prev ? { ...prev, customOrder: order } : prev
                  )
                }
              />

              {chunkActionState.message ? (
                <div
                  className={`rounded-xl border-2 border-[#18181B] px-3 py-2 text-xs font-bold ${
                    chunkActionState.isError
                      ? 'bg-[#FFE4E6] text-[#9F1239]'
                      : 'bg-[#EFF6FF] text-[#1D4ED8]'
                  }`}
                >
                  {chunkActionState.message}
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t-2 border-[#18181B] bg-white px-4 py-3">
              <button
                type="button"
                disabled={Boolean(chunkActionState.busyKey)}
                onClick={() => setGenerateModal(null)}
                className="rounded-xl border-2 border-[#18181B] bg-white px-4 py-2 text-xs font-black text-[#18181B] disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={Boolean(chunkActionState.busyKey)}
                onClick={() => void handleConfirmGenerateMore()}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#10B981] px-4 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm disabled:opacity-60"
              >
                {chunkActionState.busyKey ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {chunkActionState.busyKey
                  ? 'Đang xử lý...'
                  : `Sinh thêm ${generateModal.count} câu ngay`}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

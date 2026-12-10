'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSafeLiveQuery } from '@/lib/db/hooks';
import {
  BookOpen,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  PlusCircle,
  Square,
  Swords,
  Trash2,
} from 'lucide-react';
import { db } from '@/lib/db/dexie';
import {
  deleteDocumentCascade,
  generateMoreQuestionsForChunk,
} from '@/lib/ai/ingestionPipeline';
import { AcademicMarkdown } from '@/components/academic/AcademicMarkdown';
import { soundEngine } from '@/lib/audio/soundEngine';
import type { TopicPriorityTag } from '@/types/arena';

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

export function TopicMapSelector() {
  const router = useRouter();
  const documents = useSafeLiveQuery(
    () => db.documents.orderBy('createdAt').reverse().toArray(),
    [],
    []
  );
  const topics = useSafeLiveQuery(
    () => db.topics.orderBy('orderIndex').toArray(),
    [],
    []
  );
  const allQuestionsRaw = useSafeLiveQuery(
    () => db.questions.toArray(),
    [],
    []
  );
  const questions = useMemo(
    () => allQuestionsRaw.filter((q) => !q.parentQuestionId),
    [allQuestionsRaw]
  );

  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([]);
  const [collapsedDocIds, setCollapsedDocIds] = useState<Record<string, boolean>>(
    {}
  );
  const [chunkActionState, setChunkActionState] = useState<{
    busyKey: string | null;
    message: string | null;
  }>({ busyKey: null, message: null });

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

  const handleGenerateMoreChunk = async (
    docId: string,
    startPage: number,
    endPage: number
  ) => {
    const key = `${docId}:${startPage}-${endPage}`;
    setChunkActionState({ busyKey: key, message: null });
    try {
      const res = await generateMoreQuestionsForChunk({
        documentId: docId,
        startPage,
        endPage,
        count: 5,
      });
      soundEngine.playCorrect(2);
      setChunkActionState({ busyKey: null, message: res.message });
    } catch (err) {
      soundEngine.playWrong();
      setChunkActionState({
        busyKey: null,
        message:
          err instanceof Error
            ? err.message
            : 'Không thể sinh thêm câu hỏi từ cụm trang này.',
      });
    }
  };

  return (
    <section className="space-y-4 rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h2 className="text-lg font-black text-[#18181B]">
            Bản Đồ Chương Mục &amp; Tài Liệu Đã Nạp ({documents.length} tài liệu ·{' '}
            {topics.length} chương)
          </h2>
          <p className="text-xs font-medium text-[#52525B]">
            Tick chọn 1 hoặc trộn nhiều chương để đưa vào Sảnh Đấu (hoặc để
            trống để chọn tất cả)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

      {documents.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-[#D4D4D8] bg-[#FFFDF7] p-8 text-center text-sm font-medium text-[#52525B]">
          Chưa có tài liệu nào. Hãy kéo-thả tệp ở trên hoặc nạp lại Bộ đề Demo
          trong Cài đặt.
        </div>
      ) : (
        <div className="space-y-4">
          {documents.map((doc) => {
            const docTopics = topics.filter((t) => t.documentId === doc.id);
            const docQCount = questionCountByDoc.get(doc.id) ?? 0;
            const isCollapsed = Boolean(collapsedDocIds[doc.id]);

            return (
              <div
                key={doc.id}
                className="rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4 shadow-tactile-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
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
                      {doc.status === 'processing' ? (
                        <span className="rounded-lg border border-[#18181B] bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-black text-[#92400E]">
                          Đang bóc tách ({doc.processedChunks}/{doc.totalChunks})
                        </span>
                      ) : null}
                    </div>
                    <h3 className="text-base font-black text-[#18181B]">
                      {doc.title}
                    </h3>
                    <p className="text-xs font-medium leading-relaxed text-[#52525B]">
                      {doc.summary}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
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
                                  void handleGenerateMoreChunk(
                                    doc.id,
                                    range.startPage,
                                    range.endPage
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] px-2.5 py-1 text-[11px] font-extrabold text-[#18181B] hover:bg-[#EFF6FF] disabled:opacity-60"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <PlusCircle className="h-3 w-3 text-[#059669]" />
                                )}
                                Sinh thêm câu · Tr.{range.startPage}–{range.endPage}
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
    </section>
  );
}

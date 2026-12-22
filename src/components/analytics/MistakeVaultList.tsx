'use client';

import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useSafeLiveQuery } from '@/lib/db/hooks';
import {
  CheckCircle2,
  Database,
  FileText,
  Pencil,
  Search,
  ShieldAlert,
  Swords,
} from 'lucide-react';
import { db } from '@/lib/db/dexie';
import { useArena } from '@/components/providers/ArenaProvider';
import {
  ALL_COURSES_ID,
  filterScopeByCourse,
  getActiveCourses,
} from '@/lib/engine/courseManager';
import { AcademicMarkdown } from '@/components/academic/AcademicMarkdown';
import { saveArenaLaunchConfig } from '@/lib/engine/sessionConfig';
import { soundEngine } from '@/lib/audio/soundEngine';
import type { MistakeStatus, QuestionRecord, QuestionType } from '@/types/arena';

const InlineQuestionEditor = dynamic(
  () =>
    import('@/components/academic/InlineQuestionEditor').then(
      (m) => m.InlineQuestionEditor
    ),
  { ssr: false }
);

const PdfSourceDrawer = dynamic(
  () =>
    import('@/components/academic/PdfSourceDrawer').then(
      (m) => m.PdfSourceDrawer
    ),
  { ssr: false }
);

const PAGE_SIZE = 20;

const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  single_choice: '1 đáp án',
  multi_choice: 'Nhiều đáp án',
  short_answer: 'Điền kết quả',
  spot_the_error: 'Tìm bước sai',
};

const STATUS_META: Record<
  MistakeStatus,
  { label: string; className: string }
> = {
  active: {
    label: 'Cần xóa sổ',
    className: 'border-[#18181B] bg-[#FFE4E6] text-[#BE123C]',
  },
  reviewing: {
    label: 'Đang khắc phục',
    className: 'border-[#18181B] bg-[#FEF3C7] text-[#92400E]',
  },
  cleared: {
    label: 'Đã thành thạo',
    className: 'border-[#18181B] bg-[#D1FAE5] text-[#065F46]',
  },
};

export function MistakeVaultList() {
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
  const mistakesRaw = useSafeLiveQuery(() => db.mistakes.toArray(), [], []);
  const allMistakesSorted = useMemo(
    () => [...mistakesRaw].sort((a, b) => b.lastMistakeAt - a.lastMistakeAt),
    [mistakesRaw]
  );
  const allQuestions = useSafeLiveQuery(() => db.questions.toArray(), [], []);
  const allQuestionsBase = useMemo(
    () => allQuestions.filter((q) => !q.parentQuestionId),
    [allQuestions]
  );
  const allTopics = useSafeLiveQuery(() => db.topics.toArray(), [], []);

  const courses = useMemo(() => getActiveCourses(userStats), [userStats]);
  const scoped = useMemo(
    () =>
      filterScopeByCourse({
        activeCourseId,
        courses,
        documents: allDocuments,
        topics: allTopics,
        questions: allQuestionsBase,
        mistakes: allMistakesSorted,
      }),
    [
      activeCourseId,
      courses,
      allDocuments,
      allTopics,
      allQuestionsBase,
      allMistakesSorted,
    ]
  );
  const mistakes = scoped.mistakes;
  const questions = scoped.questions;
  const topics = scoped.topics;

  const [activeTab, setActiveTab] = useState<'mistakes' | 'bank'>('mistakes');
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<MistakeStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = useDeferredValue(searchQuery);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [editingQuestion, setEditingQuestion] = useState<QuestionRecord | null>(
    null
  );
  const [sourcePreview, setSourcePreview] = useState<QuestionRecord | null>(
    null
  );

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [activeTab, topicFilter, statusFilter, deferredSearch]);

  const topicById = useMemo(
    () => new Map(topics.map((t) => [t.id, t])),
    [topics]
  );
  const questionById = useMemo(
    () => new Map(allQuestions.map((q) => [q.id, q])),
    [allQuestions]
  );

  const activeMistakeQuestionIds = useMemo(
    () =>
      mistakes
        .filter((m) => m.status !== 'cleared')
        .map((m) => m.questionId),
    [mistakes]
  );

  const filteredMistakes = useMemo(() => {
    const qLower = deferredSearch.trim().toLowerCase();
    return mistakes.filter((m) => {
      const question = questionById.get(m.questionId);
      if (!question) return false;
      const topicOk = topicFilter === 'all' || m.topicId === topicFilter;
      const statusOk = statusFilter === 'all' || m.status === statusFilter;
      const searchOk =
        !qLower ||
        question.stemLatex.toLowerCase().includes(qLower) ||
        question.trapCategory.toLowerCase().includes(qLower);
      return topicOk && statusOk && searchOk;
    });
  }, [mistakes, questionById, topicFilter, statusFilter, deferredSearch]);

  const filteredBank = useMemo(() => {
    const qLower = deferredSearch.trim().toLowerCase();
    return questions.filter((q) => {
      const topicOk = topicFilter === 'all' || q.topicId === topicFilter;
      const searchOk =
        !qLower ||
        q.stemLatex.toLowerCase().includes(qLower) ||
        q.trapCategory.toLowerCase().includes(qLower);
      return topicOk && searchOk;
    });
  }, [questions, topicFilter, deferredSearch]);

  const visibleMistakes = useMemo(
    () => filteredMistakes.slice(0, visibleCount),
    [filteredMistakes, visibleCount]
  );

  const visibleBank = useMemo(
    () => filteredBank.slice(0, visibleCount),
    [filteredBank, visibleCount]
  );

  const handleLaunchRedemption = () => {
    if (activeMistakeQuestionIds.length === 0) return;
    soundEngine.playPowerUp();
    saveArenaLaunchConfig({
      mode: 'redemption',
      pace: 'deep_reflection',
      secondsPerQuestion: 60,
      topicIds: topics.map((t) => t.id),
      difficulties: [1, 2, 3],
      questionTypes: [
        'single_choice',
        'multi_choice',
        'short_answer',
        'spot_the_error',
      ],
      feynmanOnly: false,
      questionIds: activeMistakeQuestionIds,
      createdAt: Date.now(),
    });
    router.push('/arena?mode=redemption');
  };

  return (
    <div className="space-y-5">
      {/* Header & Redemption CTA */}
      <section className="rounded-3xl border-2 border-[#18181B] bg-[#FFF1F3] p-5 shadow-tactile">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#F43F5E] text-white shadow-tactile-sm">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-black text-[#18181B] sm:text-2xl">
                Kho Lỗi Sai &amp; Ngân Hàng Câu Hỏi Chỉnh Sửa Trực Tiếp
              </h1>
              <p className="text-xs font-medium text-[#3F3F46] sm:text-sm">
                Tự động gom mọi câu sai kèm tần suất mắc bẫy &amp; nhắc ôn SRS
                nhẹ. Nhấn nút <strong>Sửa trực tiếp</strong> ở bất kỳ thẻ nào để
                chỉnh công thức KaTeX ngay lập tức.
              </p>
              {scoped.isFiltered ? (
                <button
                  type="button"
                  onClick={() => setActiveCourseId(ALL_COURSES_ID)}
                  className="mt-1.5 inline-flex items-center rounded-full border border-[#18181B] bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-black text-[#92400E]"
                >
                  Đang lọc theo môn · Hiện tất cả ({allQuestionsBase.length} câu)
                </button>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            disabled={activeMistakeQuestionIds.length === 0}
            onClick={handleLaunchRedemption}
            data-testid="vault-redemption-btn"
            className="inline-flex shrink-0 items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#F43F5E] px-5 py-3 text-xs font-black text-white shadow-tactile transition active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Swords className="h-4 w-4" />
            {activeMistakeQuestionIds.length > 0
              ? `Phát động Vòng Xóa Sổ Điểm Mù (${activeMistakeQuestionIds.length} câu)`
              : 'Điểm mù đã được xóa sạch!'}
          </button>
        </div>
      </section>

      {/* Tabs + Filters */}
      <section className="space-y-4 rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('mistakes')}
              className={`inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] px-4 py-2 text-xs font-black transition ${
                activeTab === 'mistakes'
                  ? 'bg-[#F43F5E] text-white shadow-tactile-sm'
                  : 'bg-[#FFFDF7] text-[#18181B] hover:bg-[#F4F4F5]'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Kho Lỗi Sai ({mistakes.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('bank')}
              className={`inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] px-4 py-2 text-xs font-black transition ${
                activeTab === 'bank'
                  ? 'bg-[#2563EB] text-white shadow-tactile-sm'
                  : 'bg-[#FFFDF7] text-[#18181B] hover:bg-[#F4F4F5]'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              Toàn Bộ Ngân Hàng ({questions.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#52525B]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm từ khóa hoặc bẫy..."
                className="rounded-xl border-2 border-[#18181B] bg-white py-1.5 pl-8 pr-3 text-xs font-semibold text-[#18181B] placeholder-[#71717A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <select
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              className="max-w-[210px] rounded-xl border-2 border-[#18181B] bg-white px-3 py-1.5 text-xs font-semibold text-[#18181B]"
            >
              <option value="all">Tất cả chương</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>

            {activeTab === 'mistakes' ? (
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as MistakeStatus | 'all')
                }
                className="rounded-xl border-2 border-[#18181B] bg-white px-3 py-1.5 text-xs font-semibold text-[#18181B]"
              >
                <option value="all">Mọi trạng thái</option>
                <option value="active">Cần xóa sổ</option>
                <option value="reviewing">Đang khắc phục</option>
                <option value="cleared">Đã thành thạo</option>
              </select>
            ) : null}
          </div>
        </div>

        {/* Tab 1: Mistakes */}
        {activeTab === 'mistakes' ? (
          filteredMistakes.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#D4D4D8] bg-[#FFFDF7] p-8 text-center text-sm font-semibold text-[#52525B]">
              <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-[#10B981]" />
              Chưa ghi nhận lỗi sai nào khớp bộ lọc. Hãy giữ vững phong độ!
            </div>
          ) : (
            <div className="space-y-3">
              {visibleMistakes.map((m) => {
                const question = questionById.get(m.questionId);
                if (!question) return null;
                const topic = topicById.get(m.topicId);
                const statusMeta = STATUS_META[m.status];

                return (
                  <div
                    key={m.id}
                    data-testid={`mistake-card-${m.questionId}`}
                    className="rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4 shadow-tactile-sm"
                  >
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-black ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>
                        <span className="rounded-lg border border-[#18181B] bg-[#FFE4E6] px-2 py-0.5 font-mono text-[11px] font-black text-[#BE123C]">
                          Sai {m.wrongCount} lần
                        </span>
                        <span className="rounded-lg border border-[#18181B] bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-bold text-[#92400E]">
                          {question.trapCategory}
                        </span>
                        {topic ? (
                          <span className="text-[11px] font-semibold text-[#52525B]">
                            {topic.title}
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {question.sourcePage ? (
                          <button
                            type="button"
                            onClick={() => setSourcePreview(question)}
                            className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#EFF6FF] px-2.5 py-1 text-xs font-black text-[#1D4ED8] hover:bg-[#DBEAFE]"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Trang {question.sourcePage}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setEditingQuestion(question)}
                          className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-white px-3 py-1 text-xs font-black text-[#18181B] shadow-tactile-sm hover:bg-[#FEF9C3]"
                        >
                          <Pencil className="h-3.5 w-3.5 text-[#2563EB]" />
                          Sửa trực tiếp (E)
                        </button>
                      </div>
                    </div>

                    <div className="text-sm">
                      <AcademicMarkdown content={question.stemLatex} />
                    </div>
                  </div>
                );
              })}

              {filteredMistakes.length > visibleCount ? (
                <div className="pt-1 text-center">
                  <button
                    type="button"
                    data-testid="vault-load-more-mistakes"
                    onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                    className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] px-5 py-2.5 text-xs font-black text-[#18181B] shadow-tactile-sm transition hover:bg-[#FEF3C7]"
                  >
                    Xem thêm{' '}
                    {Math.min(
                      PAGE_SIZE,
                      filteredMistakes.length - visibleCount
                    )}{' '}
                    câu nữa (Đang hiển thị {visibleMistakes.length} /{' '}
                    {filteredMistakes.length})
                  </button>
                </div>
              ) : null}
            </div>
          )
        ) : /* Tab 2: Question Bank */
        filteredBank.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-[#D4D4D8] bg-[#FFFDF7] p-8 text-center text-sm font-semibold text-[#52525B]">
            Không tìm thấy câu hỏi nào trong Ngân hàng khớp bộ lọc hiện tại.
          </div>
        ) : (
          <div className="space-y-3">
            {visibleBank.map((q) => {
              const topic = topicById.get(q.topicId);
              return (
                <div
                  key={q.id}
                  data-testid={`bank-card-${q.id}`}
                  className="rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4 shadow-tactile-sm"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        title={q.id}
                        className="max-w-[130px] truncate rounded-lg border border-[#18181B] bg-[#EFF6FF] px-2 py-0.5 font-mono text-[11px] font-black text-[#1D4ED8]"
                      >
                        {q.id}
                      </span>
                      <span className="rounded-lg border border-[#18181B] bg-white px-2 py-0.5 text-[11px] font-extrabold text-[#18181B]">
                        {QUESTION_TYPE_LABEL[q.type]} · Mức {q.difficulty}
                      </span>
                      {topic ? (
                        <span className="text-[11px] font-semibold text-[#52525B]">
                          {topic.title}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {q.sourcePage ? (
                        <button
                          type="button"
                          onClick={() => setSourcePreview(q)}
                          className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#EFF6FF] px-2.5 py-1 text-xs font-black text-[#1D4ED8] hover:bg-[#DBEAFE]"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Trang {q.sourcePage}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setEditingQuestion(q)}
                        className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-white px-3 py-1 text-xs font-black text-[#18181B] shadow-tactile-sm hover:bg-[#FEF9C3]"
                      >
                        <Pencil className="h-3.5 w-3.5 text-[#2563EB]" />
                        Sửa trực tiếp (E)
                      </button>
                    </div>
                  </div>
                  <div className="text-sm">
                    <AcademicMarkdown content={q.stemLatex} />
                  </div>
                </div>
              );
            })}

            {filteredBank.length > visibleCount ? (
              <div className="pt-1 text-center">
                <button
                  type="button"
                  data-testid="vault-load-more-bank"
                  onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                  className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] px-5 py-2.5 text-xs font-black text-[#18181B] shadow-tactile-sm transition hover:bg-[#EFF6FF]"
                >
                  Xem thêm{' '}
                  {Math.min(PAGE_SIZE, filteredBank.length - visibleCount)} câu
                  nữa (Đang hiển thị {visibleBank.length} / {filteredBank.length})
                </button>
              </div>
            ) : null}
          </div>
        )}
      </section>

      {editingQuestion ? (
        <InlineQuestionEditor
          question={editingQuestion}
          isOpen={Boolean(editingQuestion)}
          onClose={() => setEditingQuestion(null)}
        />
      ) : null}

      {sourcePreview ? (
        <PdfSourceDrawer
          isOpen={Boolean(sourcePreview)}
          documentId={sourcePreview.documentId}
          topicId={sourcePreview.topicId}
          initialPage={sourcePreview.sourcePage ?? 1}
          sectionTitle={sourcePreview.sourceSection}
          onClose={() => setSourcePreview(null)}
        />
      ) : null}
    </div>
  );
}

'use client';

import React, { useMemo, useState } from 'react';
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
import { AcademicMarkdown } from '@/components/academic/AcademicMarkdown';
import { InlineQuestionEditor } from '@/components/academic/InlineQuestionEditor';
import { PdfSourceDrawer } from '@/components/academic/PdfSourceDrawer';
import { saveArenaLaunchConfig } from '@/lib/engine/sessionConfig';
import { soundEngine } from '@/lib/audio/soundEngine';
import type { MistakeStatus, QuestionRecord } from '@/types/arena';

const STATUS_META: Record<
  MistakeStatus,
  { label: string; className: string }
> = {
  active: {
    label: 'Cần xóa sổ',
    className: 'border-rose-500/45 bg-rose-500/15 text-rose-200',
  },
  reviewing: {
    label: 'Đang khắc phục',
    className: 'border-amber-500/45 bg-amber-500/15 text-amber-200',
  },
  cleared: {
    label: 'Đã thành thạo',
    className: 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200',
  },
};

export function MistakeVaultList() {
  const router = useRouter();
  const mistakesRaw = useSafeLiveQuery(() => db.mistakes.toArray(), [], []);
  const mistakes = useMemo(
    () => [...mistakesRaw].sort((a, b) => b.lastMistakeAt - a.lastMistakeAt),
    [mistakesRaw]
  );
  const allQuestions = useSafeLiveQuery(() => db.questions.toArray(), [], []);
  const questions = useMemo(
    () => allQuestions.filter((q) => !q.parentQuestionId),
    [allQuestions]
  );
  const topics = useSafeLiveQuery(() => db.topics.toArray(), [], []);

  const [activeTab, setActiveTab] = useState<'mistakes' | 'bank'>('mistakes');
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<MistakeStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingQuestion, setEditingQuestion] = useState<QuestionRecord | null>(
    null
  );
  const [sourcePreview, setSourcePreview] = useState<QuestionRecord | null>(
    null
  );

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
    const qLower = searchQuery.trim().toLowerCase();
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
  }, [mistakes, questionById, topicFilter, statusFilter, searchQuery]);

  const filteredBank = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    return questions.filter((q) => {
      const topicOk = topicFilter === 'all' || q.topicId === topicFilter;
      const searchOk =
        !qLower ||
        q.stemLatex.toLowerCase().includes(qLower) ||
        q.trapCategory.toLowerCase().includes(qLower);
      return topicOk && searchOk;
    });
  }, [questions, topicFilter, searchQuery]);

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
      <section className="rounded-2xl border border-arena-border bg-arena-surface p-5">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-arena-coral/15 text-arena-coral">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-white sm:text-2xl">
                Kho Lỗi Sai &amp; Ngân Hàng Câu Hỏi Chỉnh Sửa Trực Tiếp
              </h1>
              <p className="text-xs text-slate-300 sm:text-sm">
                Tự động gom mọi câu sai kèm tần suất mắc bẫy &amp; nhắc ôn SRS
                nhẹ. Nhấn nút <strong>Sửa trực tiếp</strong> ở bất kỳ thẻ nào để
                chỉnh công thức KaTeX ngay lập tức.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={activeMistakeQuestionIds.length === 0}
            onClick={handleLaunchRedemption}
            data-testid="vault-redemption-btn"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border-b-4 border-arena-coralDark bg-arena-coral px-5 py-3 text-xs font-extrabold text-white transition active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Swords className="h-4 w-4" />
            {activeMistakeQuestionIds.length > 0
              ? `Phát động Vòng Xóa Sổ Điểm Mù (${activeMistakeQuestionIds.length} câu)`
              : 'Điểm mù đã được xóa sạch!'}
          </button>
        </div>
      </section>

      {/* Tabs + Filters */}
      <section className="space-y-4 rounded-2xl border border-arena-border bg-arena-surface p-5">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('mistakes')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                activeTab === 'mistakes'
                  ? 'bg-arena-coral text-white'
                  : 'border border-arena-border bg-arena-canvas text-slate-300'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Kho Lỗi Sai ({mistakes.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('bank')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                activeTab === 'bank'
                  ? 'bg-arena-electric text-white'
                  : 'border border-arena-border bg-arena-canvas text-slate-300'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              Toàn Bộ Ngân Hàng ({questions.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm từ khóa hoặc bẫy..."
                className="rounded-xl border border-arena-border bg-arena-canvas py-1.5 pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:border-arena-electric focus:outline-none"
              />
            </div>

            <select
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              className="max-w-[210px] rounded-xl border border-arena-border bg-arena-canvas px-3 py-1.5 text-xs text-white"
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
                className="rounded-xl border border-arena-border bg-arena-canvas px-3 py-1.5 text-xs text-white"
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
            <div className="rounded-xl border border-dashed border-arena-border bg-arena-canvas/50 p-8 text-center text-sm text-slate-400">
              <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-arena-emerald" />
              Chưa ghi nhận lỗi sai nào khớp bộ lọc. Hãy giữ vững phong độ!
            </div>
          ) : (
            <div className="space-y-3">
              {filteredMistakes.map((m) => {
                const question = questionById.get(m.questionId);
                if (!question) return null;
                const topic = topicById.get(m.topicId);
                const statusMeta = STATUS_META[m.status];

                return (
                  <div
                    key={m.id}
                    data-testid={`mistake-card-${m.questionId}`}
                    className="rounded-xl border border-arena-border bg-arena-canvas/80 p-4"
                  >
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-lg border px-2.5 py-0.5 text-[11px] font-bold ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>
                        <span className="rounded-lg bg-rose-500/20 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-200">
                          Sai {m.wrongCount} lần
                        </span>
                        <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                          {question.trapCategory}
                        </span>
                        {topic ? (
                          <span className="text-[11px] text-slate-400">
                            {topic.title}
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {question.sourcePage ? (
                          <button
                            type="button"
                            onClick={() => setSourcePreview(question)}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/10 px-2.5 py-1 text-xs font-bold text-sky-200 hover:bg-sky-500/20"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Trang {question.sourcePage}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setEditingQuestion(question)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-arena-border bg-arena-surface px-3 py-1 text-xs font-bold text-sky-300 hover:border-arena-electric"
                        >
                          <Pencil className="h-3.5 w-3.5" />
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
            </div>
          )
        ) : (
          /* Tab 2: Question Bank */
          <div className="space-y-3">
            {filteredBank.map((q) => {
              const topic = topicById.get(q.topicId);
              return (
                <div
                  key={q.id}
                  className="rounded-xl border border-arena-border bg-arena-canvas/80 p-4"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-arena-elevated px-2 py-0.5 font-mono text-[11px] font-bold text-sky-300">
                        {q.id}
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-200">
                        {q.type} · Mức {q.difficulty}
                      </span>
                      {topic ? (
                        <span className="text-[11px] text-slate-400">
                          {topic.title}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {q.sourcePage ? (
                        <button
                          type="button"
                          onClick={() => setSourcePreview(q)}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/10 px-2.5 py-1 text-xs font-bold text-sky-200 hover:bg-sky-500/20"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Trang {q.sourcePage}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setEditingQuestion(q)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-arena-border bg-arena-surface px-3 py-1 text-xs font-bold text-sky-300 hover:border-arena-electric"
                      >
                        <Pencil className="h-3.5 w-3.5" />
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
          </div>
        )}
      </section>

      <InlineQuestionEditor
        question={editingQuestion}
        isOpen={Boolean(editingQuestion)}
        onClose={() => setEditingQuestion(null)}
      />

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

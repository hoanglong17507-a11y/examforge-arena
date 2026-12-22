'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  FileText,
  Printer,
  Square,
} from 'lucide-react';
import { db } from '@/lib/db/dexie';
import { useSafeLiveQuery } from '@/lib/db/hooks';
import { useArena } from '@/components/providers/ArenaProvider';
import {
  ALL_COURSES_ID,
  filterScopeByCourse,
  getActiveCourses,
} from '@/lib/engine/courseManager';
import { AcademicMarkdown } from '@/components/academic/AcademicMarkdown';
import { soundEngine } from '@/lib/audio/soundEngine';
import type { QuestionRecord } from '@/types/arena';

export default function CheatSheetPage() {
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
  const questionsRaw = useSafeLiveQuery(() => db.questions.toArray(), [], []);
  const allQuestions = useMemo(
    () => questionsRaw.filter((q) => !q.parentQuestionId),
    [questionsRaw]
  );
  const mistakes = useSafeLiveQuery(() => db.mistakes.toArray(), [], []);

  const courses = useMemo(() => getActiveCourses(userStats), [userStats]);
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
  const [includePersonalTraps, setIncludePersonalTraps] = useState(true);
  const [expandedDocIds, setExpandedDocIds] = useState<Record<string, boolean>>(
    {}
  );

  // Pre-index questions by topicId once in O(Q) instead of O(T * Q) on render
  const questionsByTopicId = useMemo(() => {
    const map = new Map<string, QuestionRecord[]>();
    for (const q of questions) {
      if (!q.topicId) continue;
      const list = map.get(q.topicId);
      if (list) {
        list.push(q);
      } else {
        map.set(q.topicId, [q]);
      }
    }
    return map;
  }, [questions]);

  const docGroups = useMemo(() => {
    const topicsByDocId = new Map<string, typeof topics>();
    for (const t of topics) {
      const list = topicsByDocId.get(t.documentId);
      if (list) {
        list.push(t);
      } else {
        topicsByDocId.set(t.documentId, [t]);
      }
    }
    return documents
      .map((doc) => ({
        doc,
        docTopics: topicsByDocId.get(doc.id) ?? [],
      }))
      .filter((g) => g.docTopics.length > 0);
  }, [documents, topics]);

  const effectiveTopicIds = useMemo(
    () =>
      selectedTopicIds.length > 0
        ? selectedTopicIds
        : topics.map((t) => t.id),
    [selectedTopicIds, topics]
  );

  const visibleTopics = useMemo(() => {
    const effectiveSet = new Set(effectiveTopicIds);
    return topics.filter((t) => effectiveSet.has(t.id));
  }, [topics, effectiveTopicIds]);

  const personalMistakeQuestionIds = useMemo(
    () => new Set(mistakes.map((m) => m.questionId)),
    [mistakes]
  );

  const handleToggleTopic = (id: string) => {
    soundEngine.playClick();
    setSelectedTopicIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleToggleDocTopics = (docTopicIds: string[]) => {
    soundEngine.playClick();
    setSelectedTopicIds((prev) => {
      const base = prev.length === 0 ? topics.map((t) => t.id) : prev;
      const allSelected = docTopicIds.every((id) => base.includes(id));
      if (allSelected) {
        const removeSet = new Set(docTopicIds);
        return base.filter((id) => !removeSet.has(id));
      }
      const merged = new Set(base);
      for (const id of docTopicIds) merged.add(id);
      return Array.from(merged);
    });
  };

  const handlePrint = () => {
    soundEngine.playPowerUp();
    window.print();
  };

  return (
    <div className="space-y-5">
      {/* Controls (Hidden when printing) */}
      <section className="no-print space-y-4 rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#10B981] text-[#18181B] shadow-tactile-sm">
              <FileText className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-black text-[#18181B] sm:text-2xl">
                Tờ Tóm Tắt 1 Trang A4 (Printable Cheat Sheet)
              </h1>
              <p className="text-xs font-medium text-[#52525B] sm:text-sm">
                Tổng hợp công thức KaTeX cốt lõi, điều kiện áp dụng và các bẫy
                bạn hay mắc thành bố cục A4 2 cột chuẩn in ấn.
              </p>
              {scoped.isFiltered ? (
                <button
                  type="button"
                  onClick={() => setActiveCourseId(ALL_COURSES_ID)}
                  className="mt-1.5 inline-flex items-center rounded-full border border-[#18181B] bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-black text-[#92400E]"
                >
                  Đang lọc theo môn · Hiện tất cả ({allDocuments.length} tài
                  liệu)
                </button>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] px-3 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm hover:bg-[#F4F4F5]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Dashboard
            </Link>
            <button
              type="button"
              onClick={handlePrint}
              data-testid="print-cheatsheet-btn"
              className="inline-flex items-center gap-2 rounded-xl border-2 border-[#18181B] bg-[#10B981] px-5 py-2 text-xs font-black text-[#18181B] shadow-tactile transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
            >
              <Printer className="h-4 w-4" />
              In / Xuất PDF A4
            </button>
          </div>
        </div>

        {/* Grouped Document -> Chapter Selector */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-black text-[#18181B]">
              Chọn chương đưa vào tờ A4 ({visibleTopics.length}/{topics.length}{' '}
              chương)
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSelectedTopicIds([]);
                }}
                className="rounded-lg border-2 border-[#18181B] bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-black text-[#1D4ED8]"
              >
                Hiện tất cả
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  if (topics[0]) setSelectedTopicIds([topics[0].id]);
                }}
                className="rounded-lg border-2 border-[#18181B] bg-[#FFFDF7] px-2.5 py-1 text-[11px] font-black text-[#18181B]"
              >
                Thu gọn 1 chương
              </button>
            </div>
          </div>

          <div className="max-h-[260px] space-y-2 overflow-y-auto pr-1">
            {docGroups.map((group) => {
              const docTopicIds = group.docTopics.map((t) => t.id);
              const selectedCount = docTopicIds.filter((id) =>
                effectiveTopicIds.includes(id)
              ).length;
              const allSelected = selectedCount === docTopicIds.length;
              const expanded = Boolean(expandedDocIds[group.doc.id]);

              return (
                <div
                  key={group.doc.id}
                  className="overflow-hidden rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7]"
                >
                  <div className="flex items-center justify-between gap-2 px-3 py-2">
                    <button
                      type="button"
                      onClick={() => handleToggleDocTopics(docTopicIds)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-black text-[#18181B]"
                    >
                      {allSelected ? (
                        <CheckSquare className="h-4 w-4 shrink-0 text-[#2563EB]" />
                      ) : (
                        <Square className="h-4 w-4 shrink-0 text-[#71717A]" />
                      )}
                      <span className="truncate">{group.doc.title}</span>
                      <span className="shrink-0 font-mono text-[11px] font-bold text-[#52525B]">
                        ({selectedCount}/{docTopicIds.length})
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedDocIds((prev) => ({
                          ...prev,
                          [group.doc.id]: !prev[group.doc.id],
                        }))
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#18181B] bg-white px-2 py-1 text-[11px] font-bold text-[#18181B]"
                    >
                      <span>{expanded ? 'Ẩn' : 'Chương'}</span>
                      {expanded ? (
                        <ChevronUp className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </button>
                  </div>

                  {expanded ? (
                    <div className="flex flex-wrap gap-1.5 border-t-2 border-[#18181B] bg-white p-2.5">
                      {group.docTopics.map((t) => {
                        const active = effectiveTopicIds.includes(t.id);
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => handleToggleTopic(t.id)}
                            className={`inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] px-2.5 py-1 text-xs font-bold transition ${
                              active
                                ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                                : 'bg-[#FFFDF7] text-[#52525B]'
                            }`}
                          >
                            {active ? (
                              <CheckSquare className="h-3.5 w-3.5 text-[#2563EB]" />
                            ) : (
                              <Square className="h-3.5 w-3.5" />
                            )}
                            <span className="max-w-[200px] truncate">
                              {t.title}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#18181B]">
          <input
            type="checkbox"
            checked={includePersonalTraps}
            onChange={(e) => setIncludePersonalTraps(e.target.checked)}
            className="h-4 w-4 accent-[#F43F5E]"
          />
          <span>
            Ưu tiên đánh dấu các bẫy từ Kho Lỗi Sai &amp; câu Mức 3 hay nhầm
          </span>
        </label>
      </section>

      {/* A4 Printable Sheet */}
      <article
        data-testid="a4-cheatsheet-sheet"
        className="mx-auto max-w-[210mm] rounded-2xl border-2 border-[#18181B] bg-white p-5 text-[#18181B] shadow-tactile-lg print:max-w-none print:border-0 print:p-0 print:shadow-none sm:p-7"
      >
        <header className="mb-4 border-b-2 border-slate-800 pb-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-black uppercase tracking-tight text-slate-900">
              ExamForge Arena — Bảng Tổng Hợp Công Thức &amp; Bẫy Cuối Kì
            </h2>
            <span className="font-mono text-[11px] font-semibold text-slate-600">
              Chuẩn đơn vị SI · {visibleTopics.length} chương trọng tâm
            </span>
          </div>
        </header>

        <div className="a4-print-columns space-y-3 md:columns-2 md:gap-4">
          {visibleTopics.map((topic) => {
            const topicQuestions = questionsByTopicId.get(topic.id) ?? [];
            const topicTraps = topicQuestions.filter((q) => {
              if (
                includePersonalTraps &&
                personalMistakeQuestionIds.has(q.id)
              ) {
                return true;
              }
              return q.difficulty === 3 || q.isFeynmanCheck;
            });

            return (
              <div
                key={topic.id}
                className="cheat-card mb-3 break-inside-avoid rounded-xl border border-slate-300 bg-slate-50/70 p-3 text-slate-900"
              >
                <h3 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase text-slate-900">
                  {topic.title}
                </h3>
                <p className="mt-1.5 text-[11px] leading-snug text-slate-700">
                  {topic.summary}
                </p>

                {topic.keyFormulasLatex.length > 0 ? (
                  <div className="mt-2 space-y-1 rounded-lg border border-slate-200 bg-white p-2 text-xs text-slate-900 [&_.academic-markdown]:text-slate-900 [&_strong]:text-slate-900">
                    {topic.keyFormulasLatex.map((formula, idx) => (
                      <AcademicMarkdown
                        key={idx}
                        content={`$$${formula}$$`}
                        showWarningBadge={false}
                      />
                    ))}
                  </div>
                ) : null}

                {topicTraps.length > 0 ? (
                  <div className="mt-2 space-y-1">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700">
                      Cảnh báo bẫy &amp; Điều kiện biên:
                    </div>
                    <ul className="list-disc space-y-1 pl-4 text-[11px] leading-snug text-slate-800">
                      {topicTraps.slice(0, 3).map((q) => {
                        const isPersonal = personalMistakeQuestionIds.has(q.id);
                        return (
                          <li key={q.id}>
                            <span className="font-bold">
                              {isPersonal ? '[Hay sai] ' : ''}
                              {q.trapCategory}:
                            </span>{' '}
                            <span className="text-slate-700 [&_.academic-markdown]:inline [&_.academic-markdown]:text-slate-800 [&_.academic-markdown_p]:inline">
                              <AcademicMarkdown
                                content={q.intuitionHintLatex || q.stepByStepSolutionLatex}
                                showWarningBadge={false}
                              />
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </article>
    </div>
  );
}

'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  CircleDashed,
  Map as MapIcon,
  Sigma,
} from 'lucide-react';
import { AcademicMarkdown } from '@/components/academic/AcademicMarkdown';
import {
  CONCEPT_STAGE_META,
  CONCEPT_STAGE_ORDER,
  deriveConceptTakeaway,
  inferConceptStage,
} from '@/lib/engine/conceptArcEngine';
import type { QuestionRecord, TopicRecord } from '@/types/arena';

interface ChapterEssenceBlueprintProps {
  questions: QuestionRecord[];
  topics: TopicRecord[];
  outcomeMap: Record<string, 'correct' | 'wrong'>;
  mode: 'blitz' | 'standard';
}

export function ChapterEssenceBlueprint({
  questions,
  topics,
  outcomeMap,
  mode,
}: ChapterEssenceBlueprintProps) {
  const topicById = useMemo(
    () => new Map(topics.map((t) => [t.id, t])),
    [topics]
  );

  const chapterGroups = useMemo(() => {
    const order: string[] = [];
    const map = new Map<string, QuestionRecord[]>();
    for (const q of questions) {
      const key = q.topicId || '__general__';
      if (!map.has(key)) {
        map.set(key, []);
        order.push(key);
      }
      map.get(key)!.push(q);
    }

    return order.map((key) => {
      const items = [...(map.get(key) ?? [])].sort((a, b) => {
        const ra = CONCEPT_STAGE_ORDER.indexOf(inferConceptStage(a));
        const rb = CONCEPT_STAGE_ORDER.indexOf(inferConceptStage(b));
        return ra - rb;
      });
      const topic = topicById.get(key);
      const correctCount = items.filter((q) => outcomeMap[q.id] === 'correct').length;
      return {
        key,
        title: topic?.title ?? 'Tổng hợp chương học',
        keyFormulasLatex: topic?.keyFormulasLatex ?? [],
        items,
        correctCount,
      };
    });
  }, [questions, topicById, outcomeMap]);

  const [selectedKey, setSelectedKey] = useState<string>('');
  const activeGroup = useMemo(() => {
    if (chapterGroups.length === 0) return null;
    return (
      chapterGroups.find((g) => g.key === selectedKey) ?? chapterGroups[0]
    );
  }, [chapterGroups, selectedKey]);

  if (!activeGroup) return null;

  return (
    <section
      data-testid="chapter-essence-blueprint"
      className="space-y-4 rounded-3xl border-2 border-[#18181B] bg-[#FFFDF7] p-4 shadow-tactile-sm sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#EDE9FE] text-[#5B21B6]">
            <MapIcon className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-black text-[#18181B] sm:text-base">
              Bản Đồ Bản Chất Chương
            </h2>
            <p className="text-[11px] font-medium text-[#52525B]">
              {mode === 'blitz'
                ? 'Chốt gọn 5 nấc cốt lõi: Gốc → Công thức → Trực giác → Giới hạn → Bẫy'
                : 'Toàn cảnh 6 nấc từ gốc rễ bản chất tới vận dụng giải sâu'}
            </p>
          </div>
        </div>
        <span className="rounded-full border-2 border-[#18181B] bg-[#D1FAE5] px-2.5 py-0.5 font-mono text-[11px] font-black text-[#065F46]">
          <BookOpenCheck className="mr-1 inline h-3.5 w-3.5" />
          Nắm vững {activeGroup.correctCount}/{activeGroup.items.length}
        </span>
      </div>

      {/* Chapter tabs when playing multiple chapters in Standard Arena */}
      {chapterGroups.length > 1 ? (
        <div className="flex flex-wrap gap-1.5">
          {chapterGroups.map((group) => {
            const active = group.key === activeGroup.key;
            return (
              <button
                key={group.key}
                type="button"
                onClick={() => setSelectedKey(group.key)}
                className={`max-w-full truncate rounded-xl border-2 border-[#18181B] px-2.5 py-1 text-[11px] font-black transition ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-tactile-sm'
                    : 'bg-white text-[#18181B] hover:bg-[#EFF6FF]'
                }`}
              >
                {group.title} ({group.correctCount}/{group.items.length})
              </button>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border-2 border-[#18181B] bg-[#18181B] px-3 py-1.5 text-xs font-black text-white">
          {activeGroup.title}
        </div>
      )}

      {/* Ordered Stage Takeaway Cards */}
      <div className="space-y-2.5">
        {activeGroup.items.map((q) => {
          const stage = inferConceptStage(q);
          const meta = CONCEPT_STAGE_META[stage];
          const takeaway = deriveConceptTakeaway(q);
          const outcome = outcomeMap[q.id];

          return (
            <div
              key={q.id}
              data-testid={`blueprint-item-${stage}`}
              className={`rounded-2xl border-2 p-3 text-xs ${
                outcome === 'wrong'
                  ? 'border-[#F43F5E] bg-[#FFF1F3]'
                  : outcome === 'correct'
                    ? 'border-[#18181B] bg-white'
                    : 'border-[#D4D4D8] bg-white/80'
              }`}
            >
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-black ${meta.badgeClass}`}
                >
                  <span>
                    {meta.stepNum}. {meta.label}
                  </span>
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-black ${
                    outcome === 'correct'
                      ? 'text-[#059669]'
                      : outcome === 'wrong'
                        ? 'text-[#BE123C]'
                        : 'text-[#71717A]'
                  }`}
                >
                  {outcome === 'correct' ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Đã nắm
                    </>
                  ) : outcome === 'wrong' ? (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Cần nhớ kỹ
                    </>
                  ) : (
                    <>
                      <CircleDashed className="h-3.5 w-3.5" />
                      Chưa kịp làm
                    </>
                  )}
                </span>
              </div>
              <div className="leading-relaxed text-[#18181B]">
                <AcademicMarkdown content={takeaway} showWarningBadge={false} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Key SI Formulas of this Chapter */}
      {activeGroup.keyFormulasLatex.length > 0 ? (
        <div className="rounded-2xl border-2 border-[#18181B] bg-[#EFF6FF] p-3.5">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-[#1D4ED8]">
            <Sigma className="h-3.5 w-3.5" />
            Công thức trọng tâm chuẩn SI
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {activeGroup.keyFormulasLatex.map((formula, idx) => (
              <div
                key={idx}
                className="overflow-x-auto rounded-xl border border-[#18181B] bg-white px-3 py-2 text-xs text-[#18181B]"
              >
                <AcademicMarkdown
                  content={`$$${formula}$$`}
                  showWarningBadge={false}
                />
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

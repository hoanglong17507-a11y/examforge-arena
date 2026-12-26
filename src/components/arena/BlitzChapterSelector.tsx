'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  FileText,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  compareDocumentGroupsForPicker,
} from '@/lib/engine/deckBuilder';
import {
  pickDefaultBlitzTopic,
  selectBlitzChapterArc,
} from '@/lib/engine/conceptArcEngine';
import { soundEngine } from '@/lib/audio/soundEngine';
import type { DocumentRecord, QuestionRecord, TopicRecord } from '@/types/arena';

interface BlitzChapterSelectorProps {
  documents: DocumentRecord[];
  topics: TopicRecord[];
  questions: QuestionRecord[];
  highScore: number;
  onSelectTopic: (topicId: string) => void;
}

export function BlitzChapterSelector({
  documents,
  topics,
  questions,
  highScore,
  onSelectTopic,
}: BlitzChapterSelectorProps) {
  const countByTopic = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of questions) {
      if (q.parentQuestionId || !q.topicId) continue;
      map.set(q.topicId, (map.get(q.topicId) ?? 0) + 1);
    }
    return map;
  }, [questions]);

  const docGroups = useMemo(() => {
    const topicsByDoc = new Map<string, TopicRecord[]>();
    for (const t of topics) {
      const list = topicsByDoc.get(t.documentId);
      if (list) list.push(t);
      else topicsByDoc.set(t.documentId, [t]);
    }
    return documents
      .map((doc) => {
        const docTopics = (topicsByDoc.get(doc.id) ?? [])
          .filter((t) => (countByTopic.get(t.id) ?? 0) > 0)
          .sort((a, b) => a.orderIndex - b.orderIndex);
        const totalQuestions = docTopics.reduce(
          (sum, t) => sum + (countByTopic.get(t.id) ?? 0),
          0
        );
        return { doc, docTopics, totalQuestions };
      })
      .filter((g) => g.totalQuestions > 0 && g.docTopics.length > 0)
      .sort(compareDocumentGroupsForPicker);
  }, [documents, topics, countByTopic]);

  const suggestedTopic = useMemo(
    () => pickDefaultBlitzTopic(topics, questions),
    [topics, questions]
  );

  const suggestedArcCount = useMemo(() => {
    if (!suggestedTopic) return 0;
    return selectBlitzChapterArc({
      topicId: suggestedTopic.id,
      questions,
      targetCount: 6,
    }).length;
  }, [suggestedTopic, questions]);

  const [expandedDocIds, setExpandedDocIds] = useState<Record<string, boolean>>(
    () => (docGroups[0] ? { [docGroups[0].doc.id]: true } : {})
  );

  const toggleDoc = (docId: string) => {
    soundEngine.playClick();
    setExpandedDocIds((prev) => ({ ...prev, [docId]: !prev[docId] }));
  };

  return (
    <div
      data-testid="blitz-chapter-selector"
      className="mx-auto max-w-3xl space-y-5"
    >
      <section className="rounded-3xl border-2 border-[#18181B] bg-[#ECFDF5] p-5 shadow-tactile sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#FFBE0B] text-[#18181B] shadow-tactile-sm">
              <Zap className="h-6 w-6 fill-current" />
            </div>
            <div>
              <h1 className="text-xl font-black text-[#18181B] sm:text-2xl">
                Blitz 60s · Vòng Bản Chất Chương
              </h1>
              <p className="mt-1 text-xs font-medium leading-relaxed text-[#3F3F46] sm:text-sm">
                Chọn <strong>1 chương</strong> để chạy gọn{' '}
                <strong>5–6 câu</strong> theo đúng mạch{' '}
                <strong>Gốc → Công thức → Trực giác → Giới hạn → Bẫy</strong>,
                mở khóa ngay <strong>Bản Đồ Bản Chất</strong> của chương!
              </p>
            </div>
          </div>

          <span className="rounded-xl border-2 border-[#18181B] bg-white px-3 py-1.5 font-mono text-xs font-black text-[#18181B] shadow-tactile-sm">
            Kỷ lục: {highScore}
          </span>
        </div>

        {suggestedTopic ? (
          <button
            type="button"
            data-testid="blitz-start-suggested-btn"
            onClick={() => {
              soundEngine.playPowerUp();
              onSelectTopic(suggestedTopic.id);
            }}
            className="mt-4 flex w-full items-center justify-between gap-3 rounded-2xl border-2 border-[#18181B] bg-[#10B981] px-4 py-3 text-left text-[#18181B] shadow-tactile transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
          >
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wide">
                <Sparkles className="h-3.5 w-3.5" />
                Gợi ý vào ngay ({suggestedArcCount} câu · 60s)
              </div>
              <div className="truncate text-sm font-black sm:text-base">
                {suggestedTopic.title}
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#FFBE0B] px-3 py-1.5 text-xs font-black">
              <Zap className="h-3.5 w-3.5 fill-current" />
              Chiến!
            </span>
          </button>
        ) : null}
      </section>

      <section className="space-y-3 rounded-3xl border-2 border-[#18181B] bg-white p-4 shadow-tactile sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-black text-[#18181B]">
            Hoặc chọn 1 chương bất kỳ
          </h2>
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#52525B] hover:text-[#18181B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Về Dashboard
          </Link>
        </div>

        {docGroups.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-[#D4D4D8] bg-[#FFFDF7] p-6 text-center text-xs font-semibold text-[#52525B]">
            Chưa có chương nào có câu hỏi. Hãy ghé{' '}
            <Link href="/library" className="font-black text-[#2563EB] underline">
              Thư viện
            </Link>{' '}
            để nạp đề.
          </div>
        ) : (
          <div className="space-y-2.5">
            {docGroups.map((group, groupIdx) => {
              const isOpen =
                expandedDocIds[group.doc.id] ?? groupIdx === 0;
              return (
                <div
                  key={group.doc.id}
                  className="overflow-hidden rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7]"
                >
                  <button
                    type="button"
                    onClick={() => toggleDoc(group.doc.id)}
                    className="flex w-full items-center justify-between gap-2 p-3 text-left transition hover:bg-[#EFF6FF]/60"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded border border-[#18181B] bg-white px-1.5 py-0.5 font-mono text-[10px] font-black uppercase text-[#18181B]">
                          <FileText className="h-2.5 w-2.5" />
                          {group.doc.fileType}
                        </span>
                        <span className="truncate text-xs font-black text-[#18181B] sm:text-sm">
                          {group.doc.title}
                        </span>
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] font-bold text-[#52525B]">
                        {group.docTopics.length} chương · {group.totalQuestions}{' '}
                        câu
                      </div>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-[#18181B]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[#18181B]" />
                    )}
                  </button>

                  {isOpen ? (
                    <div className="grid grid-cols-1 gap-2 border-t-2 border-[#18181B] bg-white p-2.5 sm:grid-cols-2">
                      {group.docTopics.map((topic) => {
                        const arcCount = selectBlitzChapterArc({
                          topicId: topic.id,
                          questions,
                          targetCount: 6,
                        }).length;
                        return (
                          <button
                            key={topic.id}
                            type="button"
                            data-testid={`blitz-topic-btn-${topic.id}`}
                            onClick={() => {
                              soundEngine.playPowerUp();
                              onSelectTopic(topic.id);
                            }}
                            className="flex flex-col justify-between gap-2 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-3 text-left transition hover:bg-[#ECFDF5] hover:shadow-tactile-sm active:translate-y-[1px]"
                          >
                            <div className="text-xs font-black leading-snug text-[#18181B]">
                              {topic.title}
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-bold">
                              <span className="rounded-lg border border-[#18181B] bg-[#FEF9C3] px-2 py-0.5 font-mono text-[10px] font-black text-[#854D0E]">
                                {arcCount} câu · Gốc → Bẫy
                              </span>
                              <span className="font-mono text-[10px] font-black text-[#52525B]">
                                {topic.totalAttempts > 0
                                  ? `Thành thạo ${topic.masteryScore}%`
                                  : 'Mới'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

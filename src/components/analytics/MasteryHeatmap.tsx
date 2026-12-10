'use client';

import React, { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Flame, Gauge, Swords, Timer } from 'lucide-react';
import { calculateExamReadiness } from '@/lib/engine/masteryCalculator';
import { saveArenaLaunchConfig } from '@/lib/engine/sessionConfig';
import { soundEngine } from '@/lib/audio/soundEngine';
import type { TopicPriorityTag, TopicRecord } from '@/types/arena';

interface MasteryHeatmapProps {
  topics: TopicRecord[];
  activeMistakesCount: number;
}

const PRIORITY_LABEL: Record<TopicPriorityTag, string> = {
  core: 'Cốt lõi',
  high_yield: 'Hay ra thi',
  trap_heavy: 'Bẫy dễ sai',
};

function getHeatmapStyle(topic: TopicRecord): {
  card: string;
  badge: string;
  statusLabel: string;
} {
  if (topic.totalAttempts === 0) {
    return {
      card: 'border-slate-700/80 bg-arena-canvas/75 hover:border-slate-500',
      badge: 'bg-slate-700/70 text-slate-200',
      statusLabel: 'Chưa kiểm tra',
    };
  }
  if (topic.masteryScore < 50) {
    return {
      card: 'border-rose-500/60 bg-rose-950/30 hover:border-rose-400',
      badge: 'bg-rose-500/25 text-rose-200',
      statusLabel: 'Nguy hiểm',
    };
  }
  if (topic.masteryScore < 80) {
    return {
      card: 'border-amber-500/60 bg-amber-950/25 hover:border-amber-400',
      badge: 'bg-amber-500/25 text-amber-200',
      statusLabel: 'Đang nắm',
    };
  }
  return {
    card: 'border-emerald-500/60 bg-emerald-950/25 hover:border-emerald-400',
    badge: 'bg-emerald-500/25 text-emerald-200',
    statusLabel: 'Thành thạo',
  };
}

export function MasteryHeatmap({
  topics,
  activeMistakesCount,
}: MasteryHeatmapProps) {
  const router = useRouter();

  const readiness = useMemo(
    () => calculateExamReadiness(topics, activeMistakesCount),
    [topics, activeMistakesCount]
  );

  const weakestTopic = useMemo(() => {
    if (topics.length === 0) return null;
    // Ưu tiên chương đã làm bài nhưng điểm thấp nhất; nếu chưa làm chương nào, chọn chương đầu tiên
    const sorted = [...topics].sort((a, b) => {
      if (a.totalAttempts > 0 && b.totalAttempts === 0) return -1;
      if (b.totalAttempts > 0 && a.totalAttempts === 0) return 1;
      return a.masteryScore - b.masteryScore;
    });
    return sorted[0];
  }, [topics]);

  const launchTopicDrill = (topicId: string) => {
    soundEngine.playPowerUp();
    saveArenaLaunchConfig({
      mode: 'standard',
      pace: 'exam_pressure',
      secondsPerQuestion: 45,
      topicIds: [topicId],
      difficulties: [1, 2, 3],
      questionTypes: [
        'single_choice',
        'multi_choice',
        'short_answer',
        'spot_the_error',
      ],
      feynmanOnly: false,
      createdAt: Date.now(),
    });
    router.push(`/arena?mode=standard&topic=${encodeURIComponent(topicId)}`);
  };

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (readiness / 100) * circumference;
  const readinessColor =
    readiness >= 75
      ? '#06D6A0'
      : readiness >= 45
        ? '#FFBE0B'
        : '#FF4D6D';

  return (
    <section className="rounded-2xl border border-arena-border bg-arena-surface p-5 shadow-arena-glow">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Exam Readiness Radial Gauge + Weakest CTA */}
        <div className="flex flex-col justify-between rounded-2xl border border-arena-border bg-arena-canvas/75 p-5 lg:col-span-4">
          <div className="flex items-center gap-4">
            <div className="relative h-28 w-28 shrink-0">
              <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
                <circle
                  cx="55"
                  cy="55"
                  r={radius}
                  fill="none"
                  stroke="#1C2742"
                  strokeWidth="10"
                />
                <circle
                  cx="55"
                  cy="55"
                  r={radius}
                  fill="none"
                  stroke={readinessColor}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span
                  data-testid="exam-readiness-value"
                  className="font-mono text-2xl font-black text-white"
                >
                  {readiness}%
                </span>
                <span className="text-[10px] font-bold uppercase text-slate-400">
                  Sẵn sàng
                </span>
              </div>
            </div>

            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-300">
                <Gauge className="h-4 w-4" />
                Chỉ Số Sẵn Sàng Thi
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Tính từ độ chính xác có trọng số gần đây, tốc độ phản xạ và số
                lỗi sai chưa xóa sổ ({activeMistakesCount} lỗi).
              </p>
            </div>
          </div>

          {weakestTopic ? (
            <div className="mt-4 space-y-2 border-t border-arena-border pt-4">
              <div className="text-[11px] text-slate-400">
                Chương cần ưu tiên nhất:{' '}
                <strong className="text-white">{weakestTopic.title}</strong>
              </div>
              <button
                type="button"
                onClick={() => launchTopicDrill(weakestTopic.id)}
                data-testid="weakest-topic-cta"
                className="flex w-full items-center justify-center gap-2 rounded-xl border-b-4 border-arena-coralDark bg-arena-coral px-4 py-2.5 text-xs font-extrabold text-white transition hover:brightness-105 active:translate-y-0.5"
              >
                <Flame className="h-4 w-4" />
                Cày ngay chương yếu nhất
              </button>
            </div>
          ) : null}
        </div>

        {/* Right: Heatmap Grid */}
        <div className="space-y-3 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-white">
                Bản Đồ Nhiệt Độ Thành Thạo Theo Chương ({topics.length} chương)
              </h2>
              <p className="text-xs text-slate-400">
                Bấm vào bất kỳ ô chương nào để vào thẳng đấu trường luyện chương đó
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
              <span className="rounded bg-rose-500/25 px-2 py-0.5 text-rose-200">
                &lt;50% Nguy hiểm
              </span>
              <span className="rounded bg-amber-500/25 px-2 py-0.5 text-amber-200">
                50–79% Đang nắm
              </span>
              <span className="rounded bg-emerald-500/25 px-2 py-0.5 text-emerald-200">
                ≥80% Thành thạo
              </span>
            </div>
          </div>

          <div
            data-testid="mastery-heatmap-grid"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            {topics.map((topic) => {
              const style = getHeatmapStyle(topic);
              const avgSec =
                topic.avgResponseMs > 0
                  ? `${(topic.avgResponseMs / 1000).toFixed(1)}s/câu`
                  : 'Chưa đo';

              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => launchTopicDrill(topic.id)}
                  data-testid={`heatmap-tile-${topic.id}`}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${style.card}`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${style.badge}`}
                    >
                      {style.statusLabel}
                    </span>
                    <span className="font-mono text-sm font-black text-white">
                      {topic.totalAttempts > 0 ? `${topic.masteryScore}%` : '--'}
                    </span>
                  </div>

                  <h3 className="line-clamp-2 text-xs font-bold text-white sm:text-sm">
                    {topic.title}
                  </h3>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                    <span>{PRIORITY_LABEL[topic.priorityTag]}</span>
                    <span className="inline-flex items-center gap-2 font-mono">
                      <span>{topic.totalAttempts} lượt</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Timer className="h-3 w-3 text-sky-300" />
                        {avgSec}
                      </span>
                      <Swords className="h-3 w-3 text-amber-300" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

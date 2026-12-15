'use client';

import React, { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Flame, Gauge, Swords, Timer } from 'lucide-react';
import { calculateExamReadiness } from '@/lib/engine/masteryCalculator';
import { saveArenaLaunchConfig } from '@/lib/engine/sessionConfig';
import { soundEngine } from '@/lib/audio/soundEngine';
import { StudyMascot } from '@/components/analytics/StudyMascot';
import type { TopicPriorityTag, TopicRecord } from '@/types/arena';

interface MasteryHeatmapProps {
  topics: TopicRecord[];
  activeMistakesCount: number;
  questionCountByTopic?: Record<string, number>;
  lastStudyAt?: number;
}

const PRIORITY_LABEL: Record<TopicPriorityTag, string> = {
  core: 'Cốt lõi',
  high_yield: 'Hay ra thi',
  trap_heavy: 'Bẫy dễ sai',
};

function getHeatmapStyle(topic: TopicRecord): {
  card: string;
  badge: string;
  bar: string;
  statusLabel: string;
} {
  if (topic.totalAttempts === 0) {
    return {
      card: 'bg-white hover:bg-[#FFFDF7]',
      badge: 'bg-[#F4F4F5] text-[#52525B]',
      bar: 'bg-[#D4D4D8]',
      statusLabel: 'Chưa kiểm tra',
    };
  }
  if (topic.masteryScore < 50) {
    return {
      card: 'bg-[#FFF1F3] hover:bg-[#FFE4E6]',
      badge: 'bg-[#FFE4E6] text-[#BE123C]',
      bar: 'bg-[#F43F5E]',
      statusLabel: 'Nguy hiểm',
    };
  }
  if (topic.masteryScore < 80) {
    return {
      card: 'bg-[#FFFBEB] hover:bg-[#FEF3C7]',
      badge: 'bg-[#FEF3C7] text-[#92400E]',
      bar: 'bg-[#F59E0B]',
      statusLabel: 'Đang nắm',
    };
  }
  return {
    card: 'bg-[#ECFDF5] hover:bg-[#D1FAE5]',
    badge: 'bg-[#D1FAE5] text-[#065F46]',
    bar: 'bg-[#10B981]',
    statusLabel: 'Thành thạo',
  };
}

export function MasteryHeatmap({
  topics,
  activeMistakesCount,
  questionCountByTopic,
  lastStudyAt,
}: MasteryHeatmapProps) {
  const router = useRouter();

  const readiness = useMemo(
    () => calculateExamReadiness(topics, activeMistakesCount),
    [topics, activeMistakesCount]
  );

  const weakestTopic = useMemo(() => {
    if (topics.length === 0) return null;
    const candidates = questionCountByTopic
      ? topics.filter((t) => (questionCountByTopic[t.id] ?? 0) > 0)
      : topics;
    const pool = candidates.length > 0 ? candidates : topics;
    const sorted = [...pool].sort((a, b) => {
      if (a.totalAttempts > 0 && b.totalAttempts === 0) return -1;
      if (b.totalAttempts > 0 && a.totalAttempts === 0) return 1;
      return a.masteryScore - b.masteryScore;
    });
    return sorted[0];
  }, [topics, questionCountByTopic]);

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
      ? '#10B981'
      : readiness >= 45
        ? '#F59E0B'
        : '#F43F5E';

  return (
    <section className="rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Exam Readiness Radial Gauge + Weakest CTA */}
        <div className="flex flex-col justify-between rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-5 lg:col-span-4">
          <div className="flex items-center gap-4">
            <div className="relative h-28 w-28 shrink-0">
              <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
                <circle
                  cx="55"
                  cy="55"
                  r={radius}
                  fill="none"
                  stroke="#E4E4E7"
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
                  className="font-mono text-2xl font-black text-[#18181B]"
                >
                  {readiness}%
                </span>
                <span className="text-[10px] font-black uppercase text-[#52525B]">
                  Sẵn sàng
                </span>
              </div>
            </div>

            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#2563EB]">
                <Gauge className="h-4 w-4" />
                Chỉ Số Sẵn Sàng Thi
              </div>
              <p className="mt-1 text-xs font-medium leading-relaxed text-[#52525B]">
                Tính từ độ chính xác có trọng số gần đây, tốc độ phản xạ và số
                lỗi sai chưa xóa sổ ({activeMistakesCount} lỗi).
              </p>
            </div>
          </div>

          <StudyMascot readiness={readiness} lastStudyAt={lastStudyAt} />

          {weakestTopic ? (
            <div className="mt-4 space-y-2 border-t-2 border-[#18181B] pt-4">
              <div className="text-[11px] font-semibold text-[#52525B]">
                Chương cần ưu tiên nhất:{' '}
                <strong className="text-[#18181B]">{weakestTopic.title}</strong>
              </div>
              <button
                type="button"
                onClick={() => launchTopicDrill(weakestTopic.id)}
                data-testid="weakest-topic-cta"
                className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#F43F5E] px-4 py-2.5 text-xs font-black text-white shadow-tactile-sm transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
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
              <h2 className="text-base font-black text-[#18181B]">
                Bản Đồ Nhiệt Độ Thành Thạo Theo Chương ({topics.length} chương)
              </h2>
              <p className="text-xs font-medium text-[#52525B]">
                Bấm vào bất kỳ ô chương nào để vào thẳng đấu trường luyện chương đó
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-black">
              <span className="rounded-full border border-[#18181B] bg-[#FFE4E6] px-2.5 py-0.5 text-[#BE123C]">
                &lt;50% Nguy hiểm
              </span>
              <span className="rounded-full border border-[#18181B] bg-[#FEF3C7] px-2.5 py-0.5 text-[#92400E]">
                50–79% Đang nắm
              </span>
              <span className="rounded-full border border-[#18181B] bg-[#D1FAE5] px-2.5 py-0.5 text-[#065F46]">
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
              const qCount = questionCountByTopic
                ? (questionCountByTopic[topic.id] ?? 0)
                : null;
              const isEmpty = qCount === 0;
              const avgSec =
                topic.avgResponseMs > 0
                  ? `${(topic.avgResponseMs / 1000).toFixed(1)}s/câu`
                  : 'Chưa đo';

              return (
                <button
                  key={topic.id}
                  type="button"
                  disabled={isEmpty}
                  title={
                    isEmpty
                      ? 'Chương này chưa có câu hỏi — hãy sinh thêm ở Thư viện'
                      : undefined
                  }
                  onClick={() => launchTopicDrill(topic.id)}
                  data-testid={`heatmap-tile-${topic.id}`}
                  className={`flex flex-col justify-between rounded-2xl border-2 border-[#18181B] p-4 text-left shadow-tactile-sm transition ${
                    isEmpty
                      ? 'cursor-not-allowed opacity-55'
                      : 'hover:-translate-y-0.5 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none'
                  } ${style.card}`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full border border-[#18181B] px-2.5 py-0.5 text-[10px] font-black uppercase ${style.badge}`}
                    >
                      {style.statusLabel}
                    </span>
                    <span className="font-mono text-sm font-black text-[#18181B]">
                      {topic.totalAttempts > 0 ? `${topic.masteryScore}%` : '--'}
                    </span>
                  </div>

                  <h3 className="line-clamp-2 text-xs font-extrabold text-[#18181B] sm:text-sm">
                    {topic.title}
                  </h3>

                  <div className="mt-3 space-y-1.5">
                    <div className="h-2.5 w-full overflow-hidden rounded-full border-2 border-[#18181B] bg-[#F4F4F5]">
                      <div
                        className={`h-full ${style.bar}`}
                        style={{
                          width: `${topic.totalAttempts > 0 ? Math.max(4, topic.masteryScore) : 0}%`,
                        }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[#52525B]">
                      <span>
                        {PRIORITY_LABEL[topic.priorityTag]}
                        {qCount !== null ? ` · ${qCount} câu` : ''}
                      </span>
                      <span className="inline-flex items-center gap-2 font-mono text-[#18181B]">
                        <span>{topic.totalAttempts} lượt</span>
                        <span className="inline-flex items-center gap-0.5">
                          <Timer className="h-3 w-3 text-[#2563EB]" />
                          {avgSec}
                        </span>
                        <Swords className="h-3 w-3 text-[#EA580C]" />
                      </span>
                    </div>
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

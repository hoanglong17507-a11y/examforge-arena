'use client';

import React, { useDeferredValue, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChevronDown,
  ChevronUp,
  Flame,
  Gauge,
  Search,
  Swords,
  Timer,
} from 'lucide-react';
import { calculateExamReadiness } from '@/lib/engine/masteryCalculator';
import { saveArenaLaunchConfig } from '@/lib/engine/sessionConfig';
import { soundEngine } from '@/lib/audio/soundEngine';
import type { TopicPriorityTag, TopicRecord } from '@/types/arena';

type HeatmapStatusFilter = 'all' | 'danger' | 'learning' | 'untouched';

const INITIAL_VISIBLE_TOPICS = 6;

interface MasteryHeatmapProps {
  topics: TopicRecord[];
  activeMistakesCount: number;
  questionCountByTopic?: Record<string, number>;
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
}: MasteryHeatmapProps) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<HeatmapStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = useDeferredValue(searchQuery);
  const [showAllTopics, setShowAllTopics] = useState(false);

  const readiness = useMemo(
    () => calculateExamReadiness(topics, activeMistakesCount),
    [topics, activeMistakesCount]
  );

  const prioritizedTopics = useMemo(() => {
    return [...topics].sort((a, b) => {
      // Weakest attempted first, then trap/high-yield unattempted, then higher mastery
      const aAttempted = a.totalAttempts > 0;
      const bAttempted = b.totalAttempts > 0;
      if (aAttempted !== bAttempted) return aAttempted ? -1 : 1;
      if (aAttempted && bAttempted) {
        return a.masteryScore - b.masteryScore;
      }
      const weight = { trap_heavy: 0, high_yield: 1, core: 2 } as const;
      return weight[a.priorityTag] - weight[b.priorityTag];
    });
  }, [topics]);

  const statusCounts = useMemo(() => {
    let danger = 0;
    let learning = 0;
    let untouched = 0;
    for (const t of topics) {
      if (t.totalAttempts === 0) untouched += 1;
      else if (t.masteryScore < 50) danger += 1;
      else if (t.masteryScore < 80) learning += 1;
    }
    return { danger, learning, untouched };
  }, [topics]);

  const filteredTopics = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return prioritizedTopics.filter((t) => {
      if (statusFilter === 'danger' && (t.totalAttempts === 0 || t.masteryScore >= 50)) {
        return false;
      }
      if (
        statusFilter === 'learning' &&
        (t.totalAttempts === 0 || t.masteryScore < 50 || t.masteryScore >= 80)
      ) {
        return false;
      }
      if (statusFilter === 'untouched' && t.totalAttempts > 0) {
        return false;
      }
      if (q && !t.title.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [prioritizedTopics, statusFilter, deferredSearch]);

  const displayedTopics = useMemo(
    () =>
      showAllTopics
        ? filteredTopics
        : filteredTopics.slice(0, INITIAL_VISIBLE_TOPICS),
    [filteredTopics, showAllTopics]
  );

  const hasMoreTopics = filteredTopics.length > INITIAL_VISIBLE_TOPICS;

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

        {/* Right: Compact Top-6 Heatmap Grid + Filters */}
        <div className="space-y-3 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-[#18181B]">
                Bản Đồ Nhiệt Thành Thạo ({topics.length} chương)
              </h2>
              <p className="text-xs font-medium text-[#52525B]">
                Ưu tiên hiển thị chương yếu &amp; hay ra thi · Bấm để luyện ngay
              </p>
            </div>

            <div className="relative min-w-[160px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#52525B]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên chương..."
                data-testid="heatmap-search-input"
                className="w-full rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] py-1 pl-7 pr-2.5 text-xs font-semibold text-[#18181B] placeholder-[#71717A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-black">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`rounded-full border px-2.5 py-1 transition ${
                statusFilter === 'all'
                  ? 'border-[#18181B] bg-[#18181B] text-white'
                  : 'border-[#D4D4D8] bg-[#FFFDF7] text-[#18181B] hover:border-[#18181B]'
              }`}
            >
              Tất cả ({topics.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('danger')}
              className={`rounded-full border px-2.5 py-1 transition ${
                statusFilter === 'danger'
                  ? 'border-[#18181B] bg-[#F43F5E] text-white'
                  : 'border-[#18181B] bg-[#FFE4E6] text-[#BE123C]'
              }`}
            >
              &lt;50% Nguy hiểm ({statusCounts.danger})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('learning')}
              className={`rounded-full border px-2.5 py-1 transition ${
                statusFilter === 'learning'
                  ? 'border-[#18181B] bg-[#FFBE0B] text-[#18181B]'
                  : 'border-[#18181B] bg-[#FEF3C7] text-[#92400E]'
              }`}
            >
              50–79% Đang nắm ({statusCounts.learning})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('untouched')}
              className={`rounded-full border px-2.5 py-1 transition ${
                statusFilter === 'untouched'
                  ? 'border-[#18181B] bg-[#2563EB] text-white'
                  : 'border-[#18181B] bg-[#F4F4F5] text-[#52525B]'
              }`}
            >
              Chưa ôn ({statusCounts.untouched})
            </button>
          </div>

          {displayedTopics.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#D4D4D8] bg-[#FFFDF7] p-6 text-center text-xs font-semibold text-[#52525B]">
              Không có chương nào khớp bộ lọc hiện tại.
            </div>
          ) : (
            <div
              data-testid="mastery-heatmap-grid"
              className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${
                showAllTopics && filteredTopics.length > INITIAL_VISIBLE_TOPICS
                  ? 'max-h-[460px] overflow-y-auto pr-1'
                  : ''
              }`}
            >
              {displayedTopics.map((topic) => {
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
                    className={`flex flex-col justify-between rounded-2xl border-2 border-[#18181B] p-3.5 text-left shadow-tactile-sm transition ${
                      isEmpty
                        ? 'cursor-not-allowed opacity-55'
                        : 'hover:-translate-y-0.5 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none'
                    } ${style.card}`}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full border border-[#18181B] px-2 py-0.5 text-[10px] font-black uppercase ${style.badge}`}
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

                    <div className="mt-2.5 space-y-1">
                      <div className="h-2 w-full overflow-hidden rounded-full border-2 border-[#18181B] bg-[#F4F4F5]">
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
          )}

          {hasMoreTopics ? (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                data-testid="heatmap-toggle-all"
                onClick={() => {
                  soundEngine.playClick();
                  setShowAllTopics((prev) => !prev);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] px-4 py-1.5 text-xs font-black text-[#18181B] shadow-tactile-sm transition hover:bg-[#EFF6FF]"
              >
                {showAllTopics ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    Thu gọn (Chỉ xem Top {INITIAL_VISIBLE_TOPICS})
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    Xem toàn bộ {filteredTopics.length} chương
                  </>
                )}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

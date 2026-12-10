'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSafeLiveQuery } from '@/lib/db/hooks';
import {
  Brain,
  CheckSquare,
  Clock,
  Flame,
  Layers,
  ShieldAlert,
  Skull,
  Sparkles,
  Square,
  Swords,
  Timer,
  Zap,
} from 'lucide-react';
import { db } from '@/lib/db/dexie';
import {
  buildSrsRescueQueue,
  getDaysUntilExam,
} from '@/lib/engine/srsEngine';
import {
  saveArenaLaunchConfig,
  type ArenaPaceMode,
} from '@/lib/engine/sessionConfig';
import { soundEngine } from '@/lib/audio/soundEngine';
import type {
  ArenaMode,
  DifficultyTier,
  QuestionType,
  TopicPriorityTag,
} from '@/types/arena';

const PRIORITY_BADGE: Record<
  TopicPriorityTag,
  { label: string; className: string }
> = {
  core: {
    label: 'Cốt lõi',
    className: 'bg-violet-500/15 text-violet-200 border-violet-400/35',
  },
  high_yield: {
    label: 'Hay ra thi',
    className: 'bg-amber-500/15 text-amber-200 border-amber-400/35',
  },
  trap_heavy: {
    label: 'Bẫy dễ sai',
    className: 'bg-rose-500/15 text-rose-200 border-rose-400/35',
  },
};

const ALL_TYPES: Array<{ id: QuestionType; label: string }> = [
  { id: 'single_choice', label: '1 Đáp án' },
  { id: 'multi_choice', label: 'Nhiều đáp án' },
  { id: 'short_answer', label: 'Điền kết quả' },
  { id: 'spot_the_error', label: 'Tìm bước sai' },
];

const DIFFICULTY_META: Array<{
  tier: DifficultyTier;
  title: string;
  desc: string;
}> = [
  { tier: 1, title: 'Mức 1 · Bản chất', desc: 'Ý nghĩa vật lý/toán học, điều kiện định lý' },
  { tier: 2, title: 'Mức 2 · Giải nhanh', desc: 'Biến đổi công thức, tính toán ngắn' },
  { tier: 3, title: 'Mức 3 · Bẫy cuối kì', desc: 'Nhầm dấu, điều kiện biên, đơn vị SI' },
];

function LobbyContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const documents = useSafeLiveQuery(() => db.documents.toArray(), [], []);
  const topics = useSafeLiveQuery(
    () => db.topics.orderBy('orderIndex').toArray(),
    [],
    []
  );
  const allQuestionsRaw = useSafeLiveQuery(() => db.questions.toArray(), [], []);
  const questions = useMemo(
    () => allQuestionsRaw.filter((q) => !q.parentQuestionId),
    [allQuestionsRaw]
  );
  const activeMistakes = useSafeLiveQuery(
    () => db.mistakes.where('status').notEqual('cleared').toArray(),
    [],
    []
  );
  const attempts = useSafeLiveQuery(() => db.attempts.toArray(), [], []);
  const userStats = useSafeLiveQuery(
    () => db.userStats.get('singleton'),
    [],
    undefined
  );
  const daysUntilExam = getDaysUntilExam(userStats?.examDate);
  const srsRescueItems = useMemo(
    () => buildSrsRescueQueue(questions, attempts, activeMistakes, topics, 10),
    [questions, attempts, activeMistakes, topics]
  );

  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([]);
  const [initializedFromQuery, setInitializedFromQuery] = useState(false);
  const [selectedDifficulties, setSelectedDifficulties] = useState<
    DifficultyTier[]
  >([1, 2, 3]);
  const [selectedTypes, setSelectedTypes] = useState<QuestionType[]>([
    'single_choice',
    'multi_choice',
    'short_answer',
    'spot_the_error',
  ]);
  const [feynmanOnly, setFeynmanOnly] = useState(false);
  const [pace, setPace] = useState<ArenaPaceMode>('exam_pressure');
  const [secondsPerQuestion, setSecondsPerQuestion] = useState<number>(45);

  useEffect(() => {
    if (initializedFromQuery || topics.length === 0) return;
    const topicsParam = searchParams.get('topics');
    if (topicsParam) {
      const requested = topicsParam
        .split(',')
        .map((s) => s.trim())
        .filter((id) => topics.some((t) => t.id === id));
      setSelectedTopicIds(
        requested.length > 0 ? requested : topics.map((t) => t.id)
      );
    } else {
      setSelectedTopicIds(topics.map((t) => t.id));
    }
    setInitializedFromQuery(true);
  }, [topics, searchParams, initializedFromQuery]);

  const effectiveTopicIds = useMemo(() => {
    if (selectedTopicIds.length > 0) return selectedTopicIds;
    return topics.map((t) => t.id);
  }, [selectedTopicIds, topics]);

  const matchedQuestions = useMemo(() => {
    return questions.filter((q) => {
      const topicOk = effectiveTopicIds.includes(q.topicId);
      const diffOk = selectedDifficulties.includes(q.difficulty);
      const typeOk = selectedTypes.includes(q.type);
      const feynmanOk = !feynmanOnly || q.isFeynmanCheck;
      return topicOk && diffOk && typeOk && feynmanOk;
    });
  }, [
    questions,
    effectiveTopicIds,
    selectedDifficulties,
    selectedTypes,
    feynmanOnly,
  ]);

  const bossQuestionsCount = useMemo(() => {
    return questions.filter(
      (q) => effectiveTopicIds.includes(q.topicId) && q.difficulty >= 2
    ).length;
  }, [questions, effectiveTopicIds]);

  const toggleTopic = (topicId: string) => {
    soundEngine.playClick();
    setSelectedTopicIds((prev) =>
      prev.includes(topicId)
        ? prev.filter((id) => id !== topicId)
        : [...prev, topicId]
    );
  };

  const toggleDifficulty = (tier: DifficultyTier) => {
    soundEngine.playClick();
    setSelectedDifficulties((prev) => {
      if (prev.includes(tier)) {
        return prev.length === 1 ? prev : prev.filter((t) => t !== tier);
      }
      return [...prev, tier];
    });
  };

  const toggleType = (type: QuestionType) => {
    soundEngine.playClick();
    setSelectedTypes((prev) => {
      if (prev.includes(type)) {
        return prev.length === 1 ? prev : prev.filter((t) => t !== type);
      }
      return [...prev, type];
    });
  };

  const launchMode = (mode: ArenaMode) => {
    soundEngine.playPowerUp();
    saveArenaLaunchConfig({
      mode,
      pace: mode === 'sudden_death' ? 'exam_pressure' : pace,
      secondsPerQuestion,
      topicIds: effectiveTopicIds,
      difficulties:
        mode === 'boss' ? [2, 3] : selectedDifficulties,
      questionTypes: selectedTypes,
      feynmanOnly,
      questionIds:
        mode === 'redemption'
          ? srsRescueItems.map((i) => i.question.id)
          : undefined,
      createdAt: Date.now(),
    });

    if (mode === 'boss') {
      router.push('/boss');
      return;
    }
    router.push(`/arena?mode=${mode}`);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-arena-border bg-arena-surface p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-arena-amber/15 text-arena-amber">
              <Swords className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-white sm:text-2xl">
                Sảnh Chọn Chế Độ & Bộ Lọc Tri Thức
              </h1>
              <p className="text-xs text-slate-300 sm:text-sm">
                Trộn chương mục, chọn tầng độ khó và nhịp độ trước khi bước vào
                đấu trường tốc độ cao.
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-arena-electric/40 bg-arena-electric/15 px-3.5 py-2 text-xs font-bold text-sky-200">
            Khớp bộ lọc:{' '}
            <span
              data-testid="lobby-matched-count"
              className="font-mono text-base text-white"
            >
              {matchedQuestions.length}
            </span>{' '}
            câu hỏi
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Column: Knowledge Filters */}
        <section className="space-y-5 rounded-2xl border border-arena-border bg-arena-surface p-5 lg:col-span-5">
          {/* Topic selection */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-white">
                <Layers className="h-4 w-4 text-arena-electric" />
                1. Chọn Chương / Chủ Đề
              </h2>
              <div className="flex gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setSelectedTopicIds(topics.map((t) => t.id))}
                  className="rounded-md border border-arena-border bg-arena-canvas px-2 py-1 font-semibold text-slate-200 hover:border-arena-electric"
                >
                  Tất cả
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedTopicIds(
                      topics
                        .filter((t) => t.priorityTag === 'high_yield')
                        .map((t) => t.id)
                    )
                  }
                  className="rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-1 font-semibold text-amber-200"
                >
                  Hay ra thi
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedTopicIds(
                      topics
                        .filter((t) => t.priorityTag === 'trap_heavy')
                        .map((t) => t.id)
                    )
                  }
                  className="rounded-md border border-rose-400/35 bg-rose-500/10 px-2 py-1 font-semibold text-rose-200"
                >
                  Bẫy dễ sai
                </button>
              </div>
            </div>

            <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
              {documents.map((doc) => {
                const docTopics = topics.filter((t) => t.documentId === doc.id);
                if (docTopics.length === 0) return null;
                return (
                  <div key={doc.id} className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {doc.title}
                    </div>
                    {docTopics.map((topic) => {
                      const checked = selectedTopicIds.includes(topic.id);
                      const badge = PRIORITY_BADGE[topic.priorityTag];
                      const count = questions.filter(
                        (q) => q.topicId === topic.id
                      ).length;
                      return (
                        <button
                          key={topic.id}
                          type="button"
                          onClick={() => toggleTopic(topic.id)}
                          className={`flex w-full items-start justify-between gap-2 rounded-xl border p-2.5 text-left text-xs transition ${
                            checked
                              ? 'border-arena-electric bg-arena-elevated text-white'
                              : 'border-arena-border bg-arena-canvas/60 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            {checked ? (
                              <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-arena-electric" />
                            ) : (
                              <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                            )}
                            <div>
                              <div className="font-semibold">{topic.title}</div>
                              <span
                                className={`mt-1 inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] text-slate-400">
                            {count} câu
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Difficulty Tiers */}
          <div className="space-y-2">
            <h2 className="text-sm font-bold text-white">
              2. Tầng Độ Khó Mục Tiêu
            </h2>
            <div className="space-y-1.5">
              {DIFFICULTY_META.map((item) => {
                const active = selectedDifficulties.includes(item.tier);
                return (
                  <button
                    key={item.tier}
                    type="button"
                    onClick={() => toggleDifficulty(item.tier)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                      active
                        ? 'border-arena-emerald bg-arena-emerald/10 text-white'
                        : 'border-arena-border bg-arena-canvas/60 text-slate-400'
                    }`}
                  >
                    <div>
                      <div className="font-bold">{item.title}</div>
                      <div className="text-[11px] opacity-80">{item.desc}</div>
                    </div>
                    {active ? (
                      <CheckSquare className="h-4 w-4 shrink-0 text-arena-emerald" />
                    ) : (
                      <Square className="h-4 w-4 shrink-0 text-slate-500" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Question Formats + Feynman Toggle */}
          <div className="space-y-2.5">
            <h2 className="text-sm font-bold text-white">
              3. Định Dạng Câu Hỏi
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {ALL_TYPES.map((t) => {
                const active = selectedTypes.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleType(t.id)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      active
                        ? 'border-arena-electric bg-arena-electric/15 text-white'
                        : 'border-arena-border bg-arena-canvas/60 text-slate-400'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-arena-border bg-arena-canvas/60 p-2.5 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={feynmanOnly}
                onChange={(e) => setFeynmanOnly(e.target.checked)}
                className="h-4 w-4 accent-arena-emerald"
              />
              <span>
                Chỉ lọc câu hỏi định tính{' '}
                <strong className="text-emerald-300">Feynman Intuition</strong>
              </span>
            </label>
          </div>
        </section>

        {/* Right Column: Pace + 4 Arena Modes */}
        <section className="space-y-4 lg:col-span-7">
          {/* Pace selector */}
          <div className="rounded-2xl border border-arena-border bg-arena-surface p-5">
            <h2 className="mb-3 text-sm font-bold text-white">
              Nhịp Độ Thi Đấu (cho Đấu Trường Tiêu Chuẩn)
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setPace('exam_pressure');
                }}
                className={`rounded-xl border p-3.5 text-left transition ${
                  pace === 'exam_pressure'
                    ? 'border-arena-coral bg-arena-coral/15 text-white'
                    : 'border-arena-border bg-arena-canvas/60 text-slate-300'
                }`}
              >
                <div className="mb-1 flex items-center gap-2 text-sm font-bold">
                  <Timer className="h-4 w-4 text-arena-coral" />
                  Áp lực phòng thi
                </div>
                <p className="text-xs text-slate-300">
                  Đếm ngược từng câu ({secondsPerQuestion}s), cộng thưởng tốc độ
                  & đẩy chuỗi Combo.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setPace('deep_reflection');
                }}
                className={`rounded-xl border p-3.5 text-left transition ${
                  pace === 'deep_reflection'
                    ? 'border-arena-emerald bg-arena-emerald/15 text-white'
                    : 'border-arena-border bg-arena-canvas/60 text-slate-300'
                }`}
              >
                <div className="mb-1 flex items-center gap-2 text-sm font-bold">
                  <Brain className="h-4 w-4 text-arena-emerald" />
                  Suy ngẫm sâu
                </div>
                <p className="text-xs text-slate-300">
                  Không giới hạn thời gian — thoải mái đặt bút biến đổi tích
                  phân, vẽ sơ đồ.
                </p>
              </button>
            </div>

            {pace === 'exam_pressure' ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span className="text-slate-300">Thời lượng mỗi câu:</span>
                {[30, 45, 60, 90].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setSecondsPerQuestion(sec)}
                    className={`rounded-lg px-2.5 py-1 font-mono font-bold ${
                      secondsPerQuestion === sec
                        ? 'bg-arena-coral text-white'
                        : 'border border-arena-border bg-arena-canvas text-slate-300'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* 4 Game Mode Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Mode 1: Standard Quizizz Arena */}
            <div className="flex flex-col justify-between rounded-2xl border border-arena-electric/45 bg-gradient-to-br from-arena-surface to-[#162344] p-5">
              <div>
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-lg bg-arena-electric/20 px-2.5 py-1 text-xs font-bold text-sky-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  Đấu Trường Quizizz
                </div>
                <h3 className="text-lg font-extrabold text-white">
                  Đấu Trường Tiêu Chuẩn
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                  4 thẻ màu 3D, Combo Fire Aura nhân điểm x5, 4 Power-ups chiến
                  thuật và Ngăn Chẩn Đoán 2 Chiều ngay khi sai.
                </p>
              </div>
              <button
                type="button"
                disabled={matchedQuestions.length === 0}
                onClick={() => launchMode('standard')}
                className="mt-4 w-full rounded-xl border-b-4 border-arena-electricDark bg-arena-electric px-4 py-3 text-sm font-extrabold text-white transition hover:brightness-105 active:translate-y-0.5 disabled:opacity-50"
              >
                Bắt Đầu Đấu ({matchedQuestions.length} câu)
              </button>
            </div>

            {/* Mode 2: Sudden Death Sprint 90s */}
            <div className="flex flex-col justify-between rounded-2xl border border-amber-500/45 bg-gradient-to-br from-arena-surface to-[#2B2214] p-5">
              <div>
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-300">
                  <Zap className="h-3.5 w-3.5" />
                  Phản xạ 90 giây
                </div>
                <h3 className="text-lg font-extrabold text-white">
                  Sinh Tồn Tốc Độ (90s)
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                  Chạy đua với đồng hồ tổng 90 giây: trả lời đúng cộng +3s, sai
                  trừ -5s và ngắt chuỗi Combo. Đo tốc độ câu/phút!
                </p>
              </div>
              <button
                type="button"
                disabled={matchedQuestions.length === 0}
                onClick={() => launchMode('sudden_death')}
                className="mt-4 w-full rounded-xl border-b-4 border-arena-amberDark bg-arena-amber px-4 py-3 text-sm font-extrabold text-arena-canvas transition hover:brightness-105 active:translate-y-0.5 disabled:opacity-50"
              >
                Vào Đường Đua 90s
              </button>
            </div>

            {/* Mode 3: Final Boss Battle */}
            <div className="flex flex-col justify-between rounded-2xl border border-arena-coral/45 bg-gradient-to-br from-arena-surface to-[#2D1526] p-5">
              <div>
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-lg bg-arena-coral/20 px-2.5 py-1 text-xs font-bold text-rose-300">
                  <Skull className="h-3.5 w-3.5" />
                  RPG Vận dụng cao
                </div>
                <h3 className="text-lg font-extrabold text-white">
                  Đấu Trùm Cuối Kì
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                  Gom toàn bộ câu Mức 2 &amp; Mức 3 ({bossQuestionsCount} câu).
                  Đúng gây sát thương chí mạng theo Combo; sai vỡ 1 trong 3 Khiên!
                </p>
              </div>
              <button
                type="button"
                disabled={bossQuestionsCount === 0}
                onClick={() => launchMode('boss')}
                className="mt-4 w-full rounded-xl border-b-4 border-arena-coralDark bg-arena-coral px-4 py-3 text-sm font-extrabold text-white transition hover:brightness-105 active:translate-y-0.5 disabled:opacity-50"
              >
                Thách Đấu Boss ({bossQuestionsCount} câu)
              </button>
            </div>

            {/* Mode 4: Redemption Round */}
            <div className="flex flex-col justify-between rounded-2xl border border-arena-emerald/45 bg-gradient-to-br from-arena-surface to-[#122926] p-5">
              <div>
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-lg bg-arena-emerald/20 px-2.5 py-1 text-xs font-bold text-emerald-300">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  SRS &amp; Ôn Gấp
                  {daysUntilExam !== null ? ` · Còn ${daysUntilExam} ngày` : ''}
                </div>
                <h3 className="text-lg font-extrabold text-white">
                  Cứu Nguy Sát Ngày Thi
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                  Ưu tiên câu đến hạn SRS, câu sai nhiều lần và câu phản xạ chậm
                  (&gt;18s) để dứt điểm lỗ hổng trước giờ thi.
                </p>
              </div>
              <button
                type="button"
                disabled={srsRescueItems.length === 0}
                onClick={() => launchMode('redemption')}
                className="mt-4 w-full rounded-xl border-b-4 border-arena-emeraldDark bg-arena-emerald px-4 py-3 text-sm font-extrabold text-arena-canvas transition hover:brightness-105 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {activeMistakes.length > 0
                  ? `Ôn Gấp ${srsRescueItems.length} Câu (${activeMistakes.length} lỗi)`
                  : `Ôn Gấp SRS (${srsRescueItems.length} câu)`}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export default function LobbyPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-arena-border bg-arena-surface p-8 text-center text-sm text-slate-300">
          Đang tải Sảnh Chọn Chế Độ...
        </div>
      }
    >
      <LobbyContent />
    </Suspense>
  );
}

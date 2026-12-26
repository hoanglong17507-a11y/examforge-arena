'use client';

import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSafeLiveQuery } from '@/lib/db/hooks';
import {
  Brain,
  CheckSquare,
  ClipboardCheck,
  Clock,
  Layers,
  ShieldAlert,
  Skull,
  Sparkles,
  Square,
  Swords,
  Timer,
  Zap,
} from 'lucide-react';
import { db, getTodayIsoDate } from '@/lib/db/dexie';
import { useArena } from '@/components/providers/ArenaProvider';
import {
  ALL_COURSES_ID,
  filterScopeByCourse,
  getActiveCourses,
  resolveEffectiveExamDate,
} from '@/lib/engine/courseManager';
import { matchesSelectedTopic } from '@/lib/engine/deckBuilder';
import { selectStandardChapterArcs } from '@/lib/engine/conceptArcEngine';
import {
  buildSrsRescueQueue,
  getDaysUntilExam,
} from '@/lib/engine/srsEngine';
import {
  saveArenaLaunchConfig,
  type ArenaPaceMode,
} from '@/lib/engine/sessionConfig';
import { soundEngine } from '@/lib/audio/soundEngine';
import { DocumentChapterPicker } from '@/components/lobby/DocumentChapterPicker';
import { QuestionFormatSelector } from '@/components/lobby/QuestionFormatSelector';
import type {
  ArenaMode,
  DifficultyTier,
  QuestionType,
} from '@/types/arena';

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
  const focusMode = searchParams.get('focus');
  const { activeCourseId, setActiveCourseId } = useArena();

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
  const allQuestionsRaw = useSafeLiveQuery(() => db.questions.toArray(), [], []);
  const allQuestions = useMemo(
    () => allQuestionsRaw.filter((q) => !q.parentQuestionId),
    [allQuestionsRaw]
  );
  const allActiveMistakes = useSafeLiveQuery(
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

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const courses = useMemo(() => getActiveCourses(userStats), [userStats]);
  const scoped = useMemo(
    () =>
      filterScopeByCourse({
        activeCourseId,
        courses,
        documents: allDocuments,
        topics: allTopics,
        questions: allQuestions,
        mistakes: allActiveMistakes,
      }),
    [
      activeCourseId,
      courses,
      allDocuments,
      allTopics,
      allQuestions,
      allActiveMistakes,
    ]
  );
  const documents = scoped.documents;
  const topics = scoped.topics;
  const questions = scoped.questions;
  const activeMistakes = scoped.mistakes;

  const effectiveExamDate = resolveEffectiveExamDate(
    activeCourseId,
    courses,
    userStats?.examDate,
    mounted ? getTodayIsoDate() : undefined
  );
  const daysUntilExam = mounted ? getDaysUntilExam(effectiveExamDate) : null;
  const srsRescueItems = useMemo(
    () => buildSrsRescueQueue(questions, attempts, activeMistakes, topics, 10),
    [questions, attempts, activeMistakes, topics]
  );

  // Start with ZERO files/chapters selected unless explicitly navigated from /library?topics=...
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
  const [standardPerChapter, setStandardPerChapter] = useState<number | 'all'>(
    10
  );

  const docParam = searchParams.get('doc');
  const prevCourseRef = useRef(activeCourseId);

  const validTopicIds = useMemo(
    () => new Set(topics.map((t) => t.id)),
    [topics]
  );

  useEffect(() => {
    if (prevCourseRef.current !== activeCourseId) {
      prevCourseRef.current = activeCourseId;
      setSelectedTopicIds((prev) => prev.filter((id) => validTopicIds.has(id)));
    }
  }, [activeCourseId, validTopicIds]);

  useEffect(() => {
    if (initializedFromQuery) return;
    if (docParam) {
      if (allDocuments.length === 0) return;
      const targetDoc = allDocuments.find((d) => d.id === docParam);
      if (!targetDoc) {
        setInitializedFromQuery(true);
        return;
      }
      if (!documents.some((d) => d.id === docParam)) {
        setActiveCourseId(ALL_COURSES_ID);
        return;
      }
      const docTopicIds = topics
        .filter((t) => t.documentId === docParam)
        .map((t) => t.id);
      if (docTopicIds.length === 0 && allTopics.some((t) => t.documentId === docParam)) {
        return;
      }
      setSelectedTopicIds(docTopicIds);
      setInitializedFromQuery(true);
      return;
    }

    if (topics.length === 0) return;
    const topicsParam = searchParams.get('topics');
    if (topicsParam) {
      const requested = topicsParam
        .split(',')
        .map((s) => s.trim())
        .filter((id) => topics.some((t) => t.id === id));
      setSelectedTopicIds(requested);
    }
    setInitializedFromQuery(true);
  }, [
    docParam,
    allDocuments,
    documents,
    allTopics,
    topics,
    searchParams,
    initializedFromQuery,
    setActiveCourseId,
  ]);

  // Questions matching selected files/chapters + difficulty + Feynman (before format filter)
  const topicScopedQuestions = useMemo(() => {
    if (selectedTopicIds.length === 0) return [];
    return questions.filter((q) => {
      const topicOk = matchesSelectedTopic(q, selectedTopicIds, validTopicIds);
      const diffOk = selectedDifficulties.includes(q.difficulty);
      const feynmanOk = !feynmanOnly || q.isFeynmanCheck;
      return topicOk && diffOk && feynmanOk;
    });
  }, [
    questions,
    selectedTopicIds,
    validTopicIds,
    selectedDifficulties,
    feynmanOnly,
  ]);

  const formatCounts = useMemo<Record<QuestionType, number>>(() => {
    const counts: Record<QuestionType, number> = {
      single_choice: 0,
      multi_choice: 0,
      short_answer: 0,
      spot_the_error: 0,
    };
    for (const q of topicScopedQuestions) {
      counts[q.type] = (counts[q.type] ?? 0) + 1;
    }
    return counts;
  }, [topicScopedQuestions]);

  const matchedQuestions = useMemo(() => {
    return topicScopedQuestions.filter((q) => selectedTypes.includes(q.type));
  }, [topicScopedQuestions, selectedTypes]);

  const standardDeckPreview = useMemo(() => {
    if (selectedTopicIds.length === 0 || matchedQuestions.length === 0) {
      return [];
    }
    return selectStandardChapterArcs({
      topics,
      selectedTopicIds,
      questions: matchedQuestions,
      perChapterCap: standardPerChapter,
    });
  }, [topics, selectedTopicIds, matchedQuestions, standardPerChapter]);

  const bossQuestionsCount = useMemo(() => {
    if (selectedTopicIds.length === 0) return 0;
    return questions.filter(
      (q) =>
        matchesSelectedTopic(q, selectedTopicIds, validTopicIds) &&
        q.difficulty >= 2 &&
        selectedTypes.includes(q.type)
    ).length;
  }, [questions, selectedTopicIds, validTopicIds, selectedTypes]);

  const toggleDifficulty = (tier: DifficultyTier) => {
    soundEngine.playClick();
    setSelectedDifficulties((prev) => {
      if (prev.includes(tier)) {
        return prev.length === 1 ? prev : prev.filter((t) => t !== tier);
      }
      return [...prev, tier];
    });
  };

  const launchMode = (mode: ArenaMode) => {
    soundEngine.playPowerUp();
    saveArenaLaunchConfig({
      mode,
      pace: mode === 'sudden_death' ? 'exam_pressure' : pace,
      secondsPerQuestion,
      topicIds: selectedTopicIds,
      difficulties: mode === 'boss' ? [2, 3] : selectedDifficulties,
      questionTypes: selectedTypes,
      feynmanOnly,
      questionsPerChapter:
        mode === 'standard' ? standardPerChapter : undefined,
      questionIds:
        mode === 'redemption'
          ? srsRescueItems.map((i) => i.question.id)
          : undefined,
      createdAt: Date.now(),
    });

    if (mode === 'boss') {
      router.push('/boss?from=lobby');
      return;
    }
    router.push(`/arena?mode=${mode}`);
  };

  const hasSelection = selectedTopicIds.length > 0;
  const topicQuerySuffix = hasSelection
    ? `?topics=${encodeURIComponent(selectedTopicIds.join(','))}`
    : '';

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border-2 border-[#18181B] bg-[#EFF6FF] p-5 shadow-tactile">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#FFBE0B] text-[#18181B] shadow-tactile-sm">
              <Swords className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-black text-[#18181B] sm:text-2xl">
                Sảnh Chọn Chế Độ &amp; Bộ Lọc Tri Thức
              </h1>
              <p className="text-xs font-medium text-[#3F3F46] sm:text-sm">
                Bấm mở từng tài liệu để chọn chương muốn ôn, trộn nhiều định
                dạng câu hỏi xen kẽ nhau rồi bước vào Đấu trường, Flashcard,
                Thi Thử hoặc Đấu Trùm.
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
          <div className="rounded-2xl border-2 border-[#18181B] bg-white px-4 py-2 text-xs font-extrabold text-[#18181B] shadow-tactile-sm">
            Khớp bộ lọc:{' '}
            <span
              data-testid="lobby-matched-count"
              className={`font-mono text-base font-black ${
                matchedQuestions.length > 0
                  ? 'text-[#2563EB]'
                  : 'text-[#E11D48]'
              }`}
            >
              {matchedQuestions.length}
            </span>{' '}
            câu hỏi
          </div>
        </div>

        {focusMode === 'sudden_death' ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#FEF9C3] px-3.5 py-2 text-xs font-black text-[#854D0E]">
            <Zap className="h-4 w-4 text-[#EA580C]" />
            <span>
              Đang chuẩn bị cho <strong>Sinh Tồn Tốc Độ (90s)</strong>: hãy
              chọn file/chương &amp; định dạng muốn trộn ở dưới rồi bấm{' '}
              <strong>&quot;Vào Đường Đua 90s&quot;</strong>!
            </span>
          </div>
        ) : null}
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Column: File -> Chapter Picker + Difficulties + Multi-Format Interleaving */}
        <section className="space-y-5 rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile lg:col-span-5">
          <DocumentChapterPicker
            documents={documents}
            topics={topics}
            questions={questions}
            selectedTopicIds={selectedTopicIds}
            onChangeSelected={setSelectedTopicIds}
            accent="blue"
            hideEmptyDocs
            initialExpandedDocId={docParam ?? undefined}
          />

          {/* Difficulty Tiers */}
          <div className="space-y-2 border-t-2 border-[#18181B] pt-4">
            <h2 className="text-sm font-black text-[#18181B]">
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
                    className={`flex w-full items-center justify-between rounded-2xl border-2 px-3 py-2 text-left text-xs transition ${
                      active
                        ? 'border-[#18181B] bg-[#D1FAE5] text-[#18181B]'
                        : 'border-[#D4D4D8] bg-[#FFFDF7] text-[#52525B]'
                    }`}
                  >
                    <div>
                      <div className="font-extrabold">{item.title}</div>
                      <div className="text-[11px] font-medium opacity-85">
                        {item.desc}
                      </div>
                    </div>
                    {active ? (
                      <CheckSquare className="h-4 w-4 shrink-0 text-[#059669]" />
                    ) : (
                      <Square className="h-4 w-4 shrink-0 text-[#71717A]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Multi-Format Question Selector (Interleaving) */}
          <div className="space-y-2.5 border-t-2 border-[#18181B] pt-4">
            <QuestionFormatSelector
              selectedTypes={selectedTypes}
              onChangeTypes={setSelectedTypes}
              formatCounts={formatCounts}
              totalMatchedCount={matchedQuestions.length}
              hasSelectedTopics={hasSelection}
              accent="blue"
              heading="3. Chọn & Xen Kẽ Nhiều Định Dạng"
            />

            <label className="flex cursor-pointer items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-2.5 text-xs font-bold text-[#18181B]">
              <input
                type="checkbox"
                checked={feynmanOnly}
                onChange={(e) => setFeynmanOnly(e.target.checked)}
                className="h-4 w-4 accent-[#10B981]"
              />
              <span>
                Chỉ lọc câu hỏi định tính{' '}
                <strong className="text-[#059669]">Feynman Intuition</strong>
              </span>
            </label>
          </div>
        </section>

        {/* Right Column: Pace + 4 Arena Modes */}
        <section className="space-y-4 lg:col-span-7">
          {/* Pace selector */}
          <div className="rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile">
            <h2 className="mb-3 text-sm font-black text-[#18181B]">
              Nhịp Độ Thi Đấu (cho Đấu Trường Tiêu Chuẩn)
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setPace('exam_pressure');
                }}
                className={`rounded-2xl border-2 p-3.5 text-left transition ${
                  pace === 'exam_pressure'
                    ? 'border-[#18181B] bg-[#FFF1F3] text-[#18181B] shadow-tactile-sm'
                    : 'border-[#D4D4D8] bg-[#FFFDF7] text-[#52525B]'
                }`}
              >
                <div className="mb-1 flex items-center gap-2 text-sm font-black">
                  <Timer className="h-4 w-4 text-[#F43F5E]" />
                  Áp lực phòng thi
                </div>
                <p className="text-xs font-medium text-[#3F3F46]">
                  Đếm ngược từng câu ({secondsPerQuestion}s), cộng thưởng tốc độ
                  &amp; đẩy chuỗi Combo.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setPace('deep_reflection');
                }}
                className={`rounded-2xl border-2 p-3.5 text-left transition ${
                  pace === 'deep_reflection'
                    ? 'border-[#18181B] bg-[#ECFDF5] text-[#18181B] shadow-tactile-sm'
                    : 'border-[#D4D4D8] bg-[#FFFDF7] text-[#52525B]'
                }`}
              >
                <div className="mb-1 flex items-center gap-2 text-sm font-black">
                  <Brain className="h-4 w-4 text-[#059669]" />
                  Suy ngẫm sâu
                </div>
                <p className="text-xs font-medium text-[#3F3F46]">
                  Không giới hạn thời gian — thoải mái đặt bút biến đổi tích
                  phân, vẽ sơ đồ.
                </p>
              </button>
            </div>

            {pace === 'exam_pressure' ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <Clock className="h-3.5 w-3.5 text-[#52525B]" />
                <span className="font-bold text-[#18181B]">
                  Thời lượng mỗi câu:
                </span>
                {[30, 45, 60, 90].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setSecondsPerQuestion(sec)}
                    className={`rounded-xl border-2 border-[#18181B] px-2.5 py-1 font-mono font-black ${
                      secondsPerQuestion === sec
                        ? 'bg-[#F43F5E] text-white'
                        : 'bg-[#FFFDF7] text-[#18181B]'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* 6 Game & Study Mode Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Mode 1: Standard Quizizz Arena */}
            <div className="flex flex-col justify-between rounded-3xl border-2 border-[#18181B] bg-[#EFF6FF] p-5 shadow-tactile">
              <div>
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border-2 border-[#18181B] bg-white px-2.5 py-0.5 text-xs font-black text-[#1D4ED8]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Đấu Trường Quizizz
                </div>
                <h3 className="text-lg font-black text-[#18181B]">
                  Đấu Trường Tiêu Chuẩn
                </h3>
                <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#3F3F46]">
                  Đi theo mạch <strong>Gốc → Công thức → Trực giác → Giới hạn → Bẫy → chốt cuối Vận dụng Bản chất</strong>, mở khóa Bản Đồ Bản Chất sau trận.
                </p>
                <div
                  data-testid="standard-cap-selector"
                  className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]"
                >
                  <span className="font-bold text-[#3F3F46]">Số câu/chương:</span>
                  {([8, 10, 12, 'all'] as const).map((cap) => {
                    const active = standardPerChapter === cap;
                    return (
                      <button
                        key={String(cap)}
                        type="button"
                        data-testid={`standard-cap-${cap}`}
                        onClick={() => {
                          soundEngine.playClick();
                          setStandardPerChapter(cap);
                        }}
                        className={`rounded-lg border-2 border-[#18181B] px-2 py-0.5 font-mono font-black transition ${
                          active
                            ? 'bg-[#2563EB] text-white'
                            : 'bg-white text-[#18181B] hover:bg-[#DBEAFE]'
                        }`}
                      >
                        {cap === 'all' ? 'Tất cả' : cap}
                      </button>
                    );
                  })}
                </div>
              </div>
              <button
                type="button"
                disabled={standardDeckPreview.length === 0}
                onClick={() => launchMode('standard')}
                data-testid="launch-standard-btn"
                className="mt-4 w-full rounded-2xl border-2 border-[#18181B] bg-[#2563EB] px-4 py-3 text-sm font-black text-white shadow-tactile-sm transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-50"
              >
                {!hasSelection
                  ? 'Chọn chương để Đấu Trường'
                  : `Bắt Đầu Đấu (${standardDeckPreview.length} câu)`}
              </button>
            </div>

            {/* Mode 2: Sudden Death Sprint 90s */}
            <div
              className={`flex flex-col justify-between rounded-3xl border-2 border-[#18181B] bg-[#FEF9C3] p-5 shadow-tactile ${
                focusMode === 'sudden_death'
                  ? 'ring-4 ring-[#F59E0B]'
                  : ''
              }`}
            >
              <div>
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border-2 border-[#18181B] bg-white px-2.5 py-0.5 text-xs font-black text-[#92400E]">
                  <Zap className="h-3.5 w-3.5" />
                  Phản xạ 90 giây
                </div>
                <h3 className="text-lg font-black text-[#18181B]">
                  Sinh Tồn Tốc Độ (90s)
                </h3>
                <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#3F3F46]">
                  Chạy đua với đồng hồ tổng 90 giây theo đúng chương &amp; dạng
                  câu đã chọn: đúng +3s, sai -5s và ngắt chuỗi Combo.
                </p>
              </div>
              <button
                type="button"
                disabled={matchedQuestions.length === 0}
                onClick={() => launchMode('sudden_death')}
                data-testid="launch-sudden-death-btn"
                className="mt-4 w-full rounded-2xl border-2 border-[#18181B] bg-[#FFBE0B] px-4 py-3 text-sm font-black text-[#18181B] shadow-tactile-sm transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-50"
              >
                {!hasSelection
                  ? 'Chọn chương để Sinh Tồn 90s'
                  : `Vào Đường Đua 90s (${matchedQuestions.length} câu)`}
              </button>
            </div>

            {/* Mode 3: Flashcard 3D & SRS */}
            <div className="flex flex-col justify-between rounded-3xl border-2 border-[#18181B] bg-[#EDE9FE] p-5 shadow-tactile">
              <div>
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border-2 border-[#18181B] bg-white px-2.5 py-0.5 text-xs font-black text-[#5B21B6]">
                  <Layers className="h-3.5 w-3.5" />
                  Ôn công thức 0 Token
                </div>
                <h3 className="text-lg font-black text-[#18181B]">
                  Flashcard 3D &amp; SRS
                </h3>
                <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#3F3F46]">
                  Lật thẻ 3D nhớ công thức SI &amp; bản chất chương trước khi
                  làm đề. Hỗ trợ tự chấm Quên / Mang máng / Đã thuộc.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playPowerUp();
                  router.push(`/flashcards${topicQuerySuffix}`);
                }}
                data-testid="launch-flashcards-from-lobby-btn"
                className="mt-4 w-full rounded-2xl border-2 border-[#18181B] bg-[#7C3AED] px-4 py-3 text-sm font-black text-white shadow-tactile-sm transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
              >
                {hasSelection
                  ? `Mở Flashcard (${selectedTopicIds.length} chương)`
                  : 'Mở Flashcard 3D'}
              </button>
            </div>

            {/* Mode 4: Minimalist Mock Exam */}
            <div className="flex flex-col justify-between rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile">
              <div>
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border-2 border-[#18181B] bg-[#EFF6FF] px-2.5 py-0.5 text-xs font-black text-[#1D4ED8]">
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  Phòng thi thật
                </div>
                <h3 className="text-lg font-black text-[#18181B]">
                  Thi Thử Cuối Kì (Thang 10)
                </h3>
                <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#3F3F46]">
                  Làm liền mạch không lộ đáp án, đồng hồ đếm ngược tổng, nộp 1
                  lần nhận điểm thang 10 &amp; điểm chữ GPA (A+ → F).
                </p>
              </div>
              <button
                type="button"
                disabled={questions.length === 0}
                onClick={() => {
                  soundEngine.playPowerUp();
                  router.push(`/mock-exam${topicQuerySuffix}`);
                }}
                data-testid="launch-mock-from-lobby-btn"
                className="mt-4 w-full rounded-2xl border-2 border-[#18181B] bg-[#18181B] px-4 py-3 text-sm font-black text-white shadow-tactile-sm transition hover:opacity-90 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-50"
              >
                {hasSelection
                  ? `Thi Thử (${matchedQuestions.length} câu khớp)`
                  : `Vào Phòng Thi Thử`}
              </button>
            </div>

            {/* Mode 5: Final Boss Battle */}
            <div className="flex flex-col justify-between rounded-3xl border-2 border-[#18181B] bg-[#FFF1F3] p-5 shadow-tactile">
              <div>
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border-2 border-[#18181B] bg-white px-2.5 py-0.5 text-xs font-black text-[#BE123C]">
                  <Skull className="h-3.5 w-3.5" />
                  RPG Vận dụng cao
                </div>
                <h3 className="text-lg font-black text-[#18181B]">
                  Đấu Trùm Cuối Kì
                </h3>
                <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#3F3F46]">
                  Gom câu Mức 2 &amp; Mức 3 trong các chương &amp; định dạng đã
                  chọn ({bossQuestionsCount} câu). Đúng gây sát thương Combo; sai vỡ Khiên!
                </p>
              </div>
              <button
                type="button"
                disabled={bossQuestionsCount === 0}
                onClick={() => launchMode('boss')}
                data-testid="launch-boss-from-lobby-btn"
                className="mt-4 w-full rounded-2xl border-2 border-[#18181B] bg-[#F43F5E] px-4 py-3 text-sm font-black text-white shadow-tactile-sm transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-50"
              >
                {!hasSelection
                  ? 'Chọn chương để Đấu Trùm'
                  : `Thách Đấu Boss (${bossQuestionsCount} câu)`}
              </button>
            </div>

            {/* Mode 6: Redemption Round */}
            <div className="flex flex-col justify-between rounded-3xl border-2 border-[#18181B] bg-[#ECFDF5] p-5 shadow-tactile">
              <div>
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border-2 border-[#18181B] bg-white px-2.5 py-0.5 text-xs font-black text-[#065F46]">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  SRS &amp; Ôn Gấp
                  {daysUntilExam !== null ? ` · Còn ${daysUntilExam} ngày` : ''}
                </div>
                <h3 className="text-lg font-black text-[#18181B]">
                  Cứu Nguy Sát Ngày Thi
                </h3>
                <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#3F3F46]">
                  Ưu tiên câu đến hạn SRS, câu sai nhiều lần và câu phản xạ chậm
                  (&gt;18s) để dứt điểm lỗ hổng trước giờ thi.
                </p>
              </div>
              <button
                type="button"
                disabled={srsRescueItems.length === 0}
                onClick={() => launchMode('redemption')}
                className="mt-4 w-full rounded-2xl border-2 border-[#18181B] bg-[#10B981] px-4 py-3 text-sm font-black text-[#18181B] shadow-tactile-sm transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-50"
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
        <div className="rounded-3xl border-2 border-[#18181B] bg-white p-8 text-center text-sm font-bold text-[#18181B]">
          Đang tải Sảnh Chọn Chế Độ...
        </div>
      }
    >
      <LobbyContent />
    </Suspense>
  );
}

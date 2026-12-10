'use client';

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useSafeLiveQuery } from '@/lib/db/hooks';
import { createId } from '@/lib/utils/id';
import confetti from 'canvas-confetti';
import {
  ArrowRight,
  Award,
  Flame,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Swords,
} from 'lucide-react';
import { db } from '@/lib/db/dexie';
import { evaluateAnswer } from '@/lib/math/answerEvaluator';
import { recordAttemptAndUpdateStats } from '@/lib/engine/masteryCalculator';
import {
  loadArenaLaunchConfig,
  saveArenaLaunchConfig,
  type ArenaLaunchConfig,
} from '@/lib/engine/sessionConfig';
import { soundEngine } from '@/lib/audio/soundEngine';
import { ComboFireHud } from '@/components/arena/ComboFireHud';
import { DiagnosticDrawer } from '@/components/arena/DiagnosticDrawer';
import { PowerUpDock, type PowerUpCharges } from '@/components/arena/PowerUpDock';
import { QuizCard } from '@/components/arena/QuizCard';
import { InlineQuestionEditor } from '@/components/academic/InlineQuestionEditor';
import { PdfSourceDrawer } from '@/components/academic/PdfSourceDrawer';
import type {
  ArenaMode,
  OptionId,
  PowerUpType,
  QuestionRecord,
  StudySessionRecord,
} from '@/types/arena';

const OPTION_KEYS: OptionId[] = ['A', 'B', 'C', 'D'];

function ArenaContent() {
  const searchParams = useSearchParams();

  const allQuestions = useSafeLiveQuery(() => db.questions.toArray(), [], []);
  const topics = useSafeLiveQuery(() => db.topics.toArray(), [], []);
  const activeMistakes = useSafeLiveQuery(
    () => db.mistakes.where('status').notEqual('cleared').toArray(),
    [],
    []
  );

  const topicMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of topics) map.set(t.id, t.title);
    return map;
  }, [topics]);

  const [sessionId, setSessionId] = useState('');
  const [sessionStartedAt, setSessionStartedAt] = useState(0);
  const [deckIds, setDeckIds] = useState<string[] | null>(null);
  const [launchConfig, setLaunchConfig] = useState<ArenaLaunchConfig | null>(
    null
  );

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedIds, setSelectedIds] = useState<OptionId[]>([]);
  const [shortAnswerText, setShortAnswerText] = useState('');
  const [eliminatedIds, setEliminatedIds] = useState<OptionId[]>([]);
  const [activePowerUps, setActivePowerUps] = useState<PowerUpType[]>([]);
  const [charges, setCharges] = useState<PowerUpCharges>({
    fifty_fifty: 2,
    hint: 3,
    freeze: 2,
    double: 2,
  });

  const [submitted, setSubmitted] = useState(false);
  const [lastIsCorrect, setLastIsCorrect] = useState<boolean | null>(null);
  const [lastPoints, setLastPoints] = useState(0);
  const [isDiagnosticOpen, setIsDiagnosticOpen] = useState(false);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isSourceOpen, setIsSourceOpen] = useState(false);

  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [missedQuestionIds, setMissedQuestionIds] = useState<string[]>([]);
  const [sessionFinished, setSessionFinished] = useState(false);

  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [isFrozen, setIsFrozen] = useState(false);
  const questionStartRef = useRef<number>(0);
  const sessionSavedRef = useRef(false);

  // Khởi tạo bộ câu hỏi cho trận đấu khi Dexie sẵn sàng
  useEffect(() => {
    if (deckIds !== null || allQuestions.length === 0) return;

    const queryMode = searchParams.get('mode') as ArenaMode | null;
    const queryTopic = searchParams.get('topic');
    const saved = loadArenaLaunchConfig();

    const effectiveMode: ArenaMode =
      queryMode ?? saved?.mode ?? 'standard';

    const config: ArenaLaunchConfig = saved ?? {
      mode: effectiveMode,
      pace: effectiveMode === 'sudden_death' ? 'exam_pressure' : 'exam_pressure',
      secondsPerQuestion: 45,
      topicIds: queryTopic ? [queryTopic] : topics.map((t) => t.id),
      difficulties: [1, 2, 3],
      questionTypes: [
        'single_choice',
        'multi_choice',
        'short_answer',
        'spot_the_error',
      ],
      feynmanOnly: false,
      createdAt: Date.now(),
    };

    if (queryTopic) {
      config.topicIds = [queryTopic];
    }
    if (queryMode) {
      config.mode = queryMode;
    }

    setLaunchConfig(config);

    let pool: QuestionRecord[] = [];
    if (config.mode === 'redemption') {
      const targetIds =
        config.questionIds && config.questionIds.length > 0
          ? config.questionIds
          : activeMistakes.map((m) => m.questionId);
      pool = allQuestions.filter((q) => targetIds.includes(q.id));
    } else {
      pool = allQuestions.filter((q) => {
        if (q.parentQuestionId) return false;
        const topicOk =
          config.topicIds.length === 0 || config.topicIds.includes(q.topicId);
        const diffOk = config.difficulties.includes(q.difficulty);
        const typeOk = config.questionTypes.includes(q.type);
        const feynmanOk = !config.feynmanOnly || q.isFeynmanCheck;
        return topicOk && diffOk && typeOk && feynmanOk;
      });
    }

    if (pool.length === 0 && config.mode !== 'redemption') {
      pool = allQuestions.filter((q) => !q.parentQuestionId);
    }

    setSessionId((prev) => prev || createId('sess'));
    setSessionStartedAt((prev) => prev || Date.now());
    setDeckIds(pool.map((q) => q.id));
    questionStartRef.current = Date.now();

    if (config.mode === 'sudden_death') {
      setSecondsLeft(90);
    } else if (config.pace === 'exam_pressure') {
      setSecondsLeft(config.secondsPerQuestion);
    } else {
      setSecondsLeft(null);
    }
  }, [deckIds, allQuestions, topics, activeMistakes, searchParams]);

  const deckQuestions = useMemo(() => {
    if (!deckIds) return [];
    const byId = new Map(allQuestions.map((q) => [q.id, q]));
    return deckIds
      .map((id) => byId.get(id))
      .filter((q): q is QuestionRecord => Boolean(q));
  }, [deckIds, allQuestions]);

  const currentQuestion = deckQuestions[currentIndex] ?? null;

  const finalizeSession = useCallback(
    async (finalCorrect: number, finalTotal: number, finalMaxCombo: number, finalScore: number) => {
      if (sessionSavedRef.current || !launchConfig) return;
      sessionSavedRef.current = true;
      setSessionFinished(true);

      const durationMs = Math.max(1000, Date.now() - sessionStartedAt);
      const record: StudySessionRecord = {
        id: sessionId,
        mode: launchConfig.mode,
        topicIds: launchConfig.topicIds,
        totalQuestions: finalTotal,
        correctCount: finalCorrect,
        maxCombo: finalMaxCombo,
        score: finalScore,
        durationMs,
        startedAt: sessionStartedAt,
        completedAt: Date.now(),
      };
      await db.studySessions.put(record);

      if (finalTotal > 0 && finalCorrect / finalTotal >= 0.6) {
        void confetti({
          particleCount: 90,
          spread: 75,
          origin: { y: 0.65 },
        });
      }
    },
    [launchConfig, sessionId, sessionStartedAt]
  );

  const submitAnswer = useCallback(
    async (overrideOptionIds?: OptionId[], timedOut = false) => {
      if (!currentQuestion || submitted || !launchConfig) return;

      const chosenOptions = overrideOptionIds ?? selectedIds;
      const timeSpentMs = Math.max(400, Date.now() - questionStartRef.current);

      const evalResult = timedOut
        ? { isCorrect: false, reason: 'Hết thời gian cho câu hỏi này.' }
        : evaluateAnswer(currentQuestion, {
            selectedOptionIds: chosenOptions,
            shortAnswerText,
          });

      const nextCombo = evalResult.isCorrect ? combo + 1 : 0;
      const nextMaxCombo = Math.max(maxCombo, nextCombo);

      const { pointsEarned } = await recordAttemptAndUpdateStats({
        sessionId,
        question: currentQuestion,
        mode: launchConfig.mode,
        submittedOptionIds:
          currentQuestion.type === 'short_answer' ? undefined : chosenOptions,
        submittedText:
          currentQuestion.type === 'short_answer' ? shortAnswerText : undefined,
        isCorrect: evalResult.isCorrect,
        timeSpentMs,
        comboAfterAnswer: nextCombo,
        powerUpsUsed: activePowerUps,
      });

      setSubmitted(true);
      setLastIsCorrect(evalResult.isCorrect);
      setLastPoints(pointsEarned);
      setAnsweredCount((c) => c + 1);

      const nextScore = Math.max(0, score + pointsEarned);
      setScore(nextScore);
      setCombo(nextCombo);
      setMaxCombo(nextMaxCombo);

      if (evalResult.isCorrect) {
        setCorrectCount((c) => c + 1);
        soundEngine.playCorrect(nextCombo);
        if (nextCombo === 3 || nextCombo === 5 || nextCombo === 7) {
          void confetti({
            particleCount: 55,
            spread: 60,
            origin: { y: 0.7 },
          });
        }
        if (launchConfig.mode === 'sudden_death') {
          setSecondsLeft((prev) => (prev !== null ? prev + 3 : prev));
        }
      } else {
        soundEngine.playWrong();
        setIsDiagnosticOpen(true);
        setMissedQuestionIds((prev) =>
          prev.includes(currentQuestion.id)
            ? prev
            : [...prev, currentQuestion.id]
        );
        if (launchConfig.mode === 'sudden_death') {
          setSecondsLeft((prev) =>
            prev !== null ? Math.max(0, prev - 5) : prev
          );
        }
      }
    },
    [
      currentQuestion,
      submitted,
      launchConfig,
      selectedIds,
      shortAnswerText,
      combo,
      maxCombo,
      sessionId,
      activePowerUps,
      score,
    ]
  );

  // Đồng hồ đếm ngược
  useEffect(() => {
    if (
      sessionFinished ||
      secondsLeft === null ||
      isFrozen ||
      !launchConfig ||
      !currentQuestion
    ) {
      return;
    }
    if (launchConfig.mode !== 'sudden_death' && submitted) {
      return;
    }

    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          if (launchConfig.mode === 'sudden_death') {
            void finalizeSession(correctCount, answeredCount, maxCombo, score);
            return 0;
          }
          void submitAnswer([], true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [
    sessionFinished,
    secondsLeft,
    isFrozen,
    launchConfig,
    currentQuestion,
    submitted,
    finalizeSession,
    correctCount,
    answeredCount,
    maxCombo,
    score,
    submitAnswer,
  ]);

  const handleToggleOption = useCallback(
    (id: OptionId) => {
      if (!currentQuestion || submitted) return;
      soundEngine.playClick();

      if (
        currentQuestion.type === 'single_choice' ||
        currentQuestion.type === 'spot_the_error'
      ) {
        setSelectedIds([id]);
        void submitAnswer([id]);
        return;
      }

      if (currentQuestion.type === 'multi_choice') {
        setSelectedIds((prev) =>
          prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
      }
    },
    [currentQuestion, submitted, submitAnswer]
  );

  const handleNextQuestion = useCallback(() => {
    if (!deckQuestions.length) return;
    soundEngine.playClick();

    if (currentIndex + 1 >= deckQuestions.length) {
      void finalizeSession(correctCount, answeredCount, maxCombo, score);
      return;
    }

    setCurrentIndex((i) => i + 1);
    setSelectedIds([]);
    setShortAnswerText('');
    setEliminatedIds([]);
    setActivePowerUps([]);
    setSubmitted(false);
    setLastIsCorrect(null);
    setLastPoints(0);
    setIsDiagnosticOpen(false);
    setIsSourceOpen(false);
    setIsFrozen(false);
    questionStartRef.current = Date.now();

    if (launchConfig && launchConfig.mode !== 'sudden_death') {
      setSecondsLeft(
        launchConfig.pace === 'exam_pressure'
          ? launchConfig.secondsPerQuestion
          : null
      );
    }
  }, [
    deckQuestions.length,
    currentIndex,
    finalizeSession,
    correctCount,
    answeredCount,
    maxCombo,
    score,
    launchConfig,
  ]);

  const handleUsePowerUp = useCallback(
    (type: PowerUpType) => {
      if (!currentQuestion || submitted || activePowerUps.includes(type)) {
        return;
      }
      if (charges[type] <= 0) return;

      soundEngine.playPowerUp();
      setCharges((prev) => ({ ...prev, [type]: prev[type] - 1 }));
      setActivePowerUps((prev) => [...prev, type]);

      if (type === 'fifty_fifty') {
        const wrongOptions = currentQuestion.options
          .filter((o) => !currentQuestion.correctOptionIds.includes(o.id))
          .map((o) => o.id);
        setEliminatedIds(wrongOptions.slice(0, 2));
      } else if (type === 'freeze') {
        setIsFrozen(true);
      }
    },
    [currentQuestion, submitted, activePowerUps, charges]
  );

  // Hệ thống phím tắt 1-4, A-D, Enter, H (Gợi ý), E (Sửa trực tiếp)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      const isTyping =
        tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Enter') {
        if (isEditorOpen) return;
        if (submitted) {
          e.preventDefault();
          handleNextQuestion();
        } else if (
          currentQuestion?.type === 'short_answer' ||
          (currentQuestion?.type === 'multi_choice' && selectedIds.length > 0)
        ) {
          e.preventDefault();
          void submitAnswer();
        }
        return;
      }

      if (isTyping || isEditorOpen || sessionFinished || !currentQuestion) return;

      const upper = e.key.toUpperCase();
      if (upper === 'E') {
        e.preventDefault();
        setIsEditorOpen(true);
        return;
      }
      if (['1', '2', '3', '4'].includes(e.key)) {
        const optId = OPTION_KEYS[Number(e.key) - 1];
        if (
          optId &&
          currentQuestion.type !== 'short_answer' &&
          !eliminatedIds.includes(optId)
        ) {
          e.preventDefault();
          handleToggleOption(optId);
        }
      } else if (['A', 'B', 'C', 'D'].includes(upper)) {
        const optId = upper as OptionId;
        if (
          currentQuestion.type !== 'short_answer' &&
          !eliminatedIds.includes(optId)
        ) {
          e.preventDefault();
          handleToggleOption(optId);
        }
      } else if (upper === 'H') {
        e.preventDefault();
        handleUsePowerUp('hint');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    submitted,
    currentQuestion,
    selectedIds.length,
    isEditorOpen,
    sessionFinished,
    eliminatedIds,
    handleNextQuestion,
    submitAnswer,
    handleToggleOption,
    handleUsePowerUp,
  ]);

  const startRedemptionWithMissed = () => {
    if (missedQuestionIds.length === 0) return;
    soundEngine.playPowerUp();
    const nextConfig: ArenaLaunchConfig = {
      mode: 'redemption',
      pace: 'deep_reflection',
      secondsPerQuestion: 60,
      topicIds: launchConfig?.topicIds ?? [],
      difficulties: [1, 2, 3],
      questionTypes: [
        'single_choice',
        'multi_choice',
        'short_answer',
        'spot_the_error',
      ],
      feynmanOnly: false,
      questionIds: missedQuestionIds,
      createdAt: Date.now(),
    };
    saveArenaLaunchConfig(nextConfig);
    sessionSavedRef.current = false;
    setSessionId(createId('sess'));
    setSessionStartedAt(Date.now());
    setLaunchConfig(nextConfig);
    setDeckIds(missedQuestionIds);
    setCurrentIndex(0);
    setSelectedIds([]);
    setShortAnswerText('');
    setEliminatedIds([]);
    setActivePowerUps([]);
    setSubmitted(false);
    setLastIsCorrect(null);
    setLastPoints(0);
    setIsDiagnosticOpen(false);
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setCorrectCount(0);
    setAnsweredCount(0);
    setMissedQuestionIds([]);
    setSessionFinished(false);
    setSecondsLeft(null);
    setIsFrozen(false);
    questionStartRef.current = Date.now();
  };

  if (deckIds === null) {
    return (
      <div className="rounded-2xl border border-arena-border bg-arena-surface p-8 text-center text-sm text-slate-300">
        Đang chuẩn bị đấu trường từ IndexedDB...
      </div>
    );
  }

  if (deckQuestions.length === 0) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-arena-border bg-arena-surface p-6 text-center">
        <h1 className="text-lg font-bold text-white">
          Không có câu hỏi nào khớp bộ lọc hiện tại
        </h1>
        <p className="mt-2 text-xs text-slate-400">
          Hãy quay lại Sảnh Đấu để chọn lại chương mục hoặc nới lỏng bộ lọc.
        </p>
        <Link
          href="/lobby"
          className="mt-4 inline-flex items-center gap-2 rounded-xl border-b-4 border-arena-electricDark bg-arena-electric px-4 py-2 text-xs font-bold text-white"
        >
          <Swords className="h-4 w-4" />
          Quay lại Sảnh Đấu
        </Link>
      </div>
    );
  }

  if (sessionFinished) {
    const accuracy =
      answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
    const elapsedMinutes = Math.max(0.1, (Date.now() - sessionStartedAt) / 60000);
    const speedPerMin = Math.round((answeredCount / elapsedMinutes) * 10) / 10;

    return (
      <div
        data-testid="arena-summary"
        className="mx-auto max-w-2xl space-y-5 rounded-2xl border border-arena-border bg-arena-surface p-6 shadow-arena-glow"
      >
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-arena-amber/20 text-arena-amber">
            <Award className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-extrabold text-white">
            Tổng Kết Trận Đấu
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Kết quả đã được ghi nhận vào IndexedDB &amp; Bản đồ Nhiệt độ Thành thạo.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-arena-border bg-arena-canvas p-3 text-center">
            <div className="text-[11px] text-slate-400">Điểm số</div>
            <div className="mt-1 font-mono text-xl font-extrabold text-amber-300">
              {score}
            </div>
          </div>
          <div className="rounded-xl border border-arena-border bg-arena-canvas p-3 text-center">
            <div className="text-[11px] text-slate-400">Chính xác</div>
            <div className="mt-1 font-mono text-xl font-extrabold text-emerald-300">
              {accuracy}% ({correctCount}/{answeredCount})
            </div>
          </div>
          <div className="rounded-xl border border-arena-border bg-arena-canvas p-3 text-center">
            <div className="text-[11px] text-slate-400">Combo Tối đa</div>
            <div className="mt-1 font-mono text-xl font-extrabold text-arena-fire">
              <Flame className="mr-1 inline h-4 w-4" />
              {maxCombo}
            </div>
          </div>
          <div className="rounded-xl border border-arena-border bg-arena-canvas p-3 text-center">
            <div className="text-[11px] text-slate-400">Tốc độ</div>
            <div className="mt-1 font-mono text-xl font-extrabold text-sky-300">
              {speedPerMin} câu/p
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {missedQuestionIds.length > 0 ? (
            <button
              type="button"
              onClick={startRedemptionWithMissed}
              className="inline-flex items-center gap-2 rounded-xl border-b-4 border-arena-coralDark bg-arena-coral px-5 py-2.5 text-xs font-extrabold text-white"
            >
              <ShieldAlert className="h-4 w-4" />
              Xóa Sổ {missedQuestionIds.length} Điểm Mù Vừa Sai
            </button>
          ) : null}

          <Link
            href="/lobby"
            className="inline-flex items-center gap-2 rounded-xl border-b-4 border-arena-electricDark bg-arena-electric px-5 py-2.5 text-xs font-extrabold text-white"
          >
            <RotateCcw className="h-4 w-4" />
            Chơi Ván Mới
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl border border-arena-border bg-arena-elevated px-4 py-2.5 text-xs font-bold text-white"
          >
            Xem Bản Đồ Nhiệt
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <ComboFireHud
        currentIndex={currentIndex}
        totalQuestions={deckQuestions.length}
        score={score}
        combo={combo}
        secondsLeft={secondsLeft}
        isFrozen={isFrozen}
        isSuddenDeath={launchConfig?.mode === 'sudden_death'}
        onOpenEditor={() => setIsEditorOpen(true)}
      />

      {currentQuestion ? (
        <QuizCard
          question={currentQuestion}
          topicTitle={topicMap.get(currentQuestion.topicId)}
          selectedIds={selectedIds}
          shortAnswerText={shortAnswerText}
          eliminatedIds={eliminatedIds}
          showHint={activePowerUps.includes('hint')}
          submitted={submitted}
          isCorrect={lastIsCorrect}
          pointsAwarded={lastPoints}
          doubleActive={activePowerUps.includes('double')}
          onToggleOption={handleToggleOption}
          onShortAnswerChange={setShortAnswerText}
          onSubmitAnswer={() => void submitAnswer()}
          onOpenEditor={() => setIsEditorOpen(true)}
          onOpenSource={() => setIsSourceOpen(true)}
        />
      ) : null}

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex-1">
          {currentQuestion ? (
            <PowerUpDock
              charges={charges}
              activeThisQuestion={activePowerUps}
              questionType={currentQuestion.type}
              hasTimer={secondsLeft !== null}
              submitted={submitted}
              onUsePowerUp={handleUsePowerUp}
            />
          ) : null}
        </div>

        {submitted ? (
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            {!isDiagnosticOpen ? (
              <button
                type="button"
                onClick={() => setIsDiagnosticOpen(true)}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-arena-coral/50 bg-arena-coral/15 px-4 py-3 text-xs font-extrabold text-rose-200 hover:bg-arena-coral/25 sm:w-auto"
              >
                Phân tích &amp; Sửa lỗi
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleNextQuestion}
              data-testid="next-question-btn"
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-b-4 border-arena-electricDark bg-arena-electric px-6 py-3 text-sm font-extrabold text-white transition hover:brightness-105 active:translate-y-0.5 sm:w-auto"
            >
              <span>
                {currentIndex + 1 >= deckQuestions.length
                  ? 'Xem Tổng Kết'
                  : 'Câu Tiếp Theo (Enter)'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        ) : null}
      </div>

      {currentQuestion ? (
        <DiagnosticDrawer
          isOpen={isDiagnosticOpen}
          question={currentQuestion}
          topicTitle={topicMap.get(currentQuestion.topicId) ?? 'Chủ đề chung'}
          chosenOptionIds={selectedIds}
          chosenText={shortAnswerText}
          isCorrect={Boolean(lastIsCorrect)}
          onClose={() => setIsDiagnosticOpen(false)}
          onOpenEditor={() => setIsEditorOpen(true)}
          onOpenSource={() => setIsSourceOpen(true)}
          onRedemptionCleared={(xp) => setScore((s) => s + xp)}
        />
      ) : null}

      <InlineQuestionEditor
        question={currentQuestion}
        isOpen={isEditorOpen}
        onClose={() => setIsEditorOpen(false)}
      />

      {currentQuestion ? (
        <PdfSourceDrawer
          isOpen={isSourceOpen}
          documentId={currentQuestion.documentId}
          topicId={currentQuestion.topicId}
          initialPage={currentQuestion.sourcePage ?? 1}
          sectionTitle={currentQuestion.sourceSection}
          onClose={() => setIsSourceOpen(false)}
        />
      ) : null}

      <p className="text-center text-[11px] text-slate-400">
        <Sparkles className="mr-1 inline h-3 w-3 text-arena-amber" />
        Phím tắt: <kbd className="rounded bg-arena-surface px-1.5">1–4</kbd> hoặc{' '}
        <kbd className="rounded bg-arena-surface px-1.5">A–D</kbd> chọn đáp án ·{' '}
        <kbd className="rounded bg-arena-surface px-1.5">H</kbd> gợi ý bản chất ·{' '}
        <kbd className="rounded bg-arena-surface px-1.5">E</kbd> sửa trực tiếp ·{' '}
        <kbd className="rounded bg-arena-surface px-1.5">Enter</kbd> nộp / qua câu
      </p>
    </div>
  );
}

export default function ArenaPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-arena-border bg-arena-surface p-8 text-center text-sm text-slate-300">
          Đang tải Đấu Trường Quizizz...
        </div>
      }
    >
      <ArenaContent />
    </Suspense>
  );
}

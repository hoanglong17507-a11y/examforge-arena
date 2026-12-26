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
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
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
  Zap,
} from 'lucide-react';
import { db, ensureUserStats } from '@/lib/db/dexie';
import { scheduleBackgroundCloudSync } from '@/lib/cloud/syncEngine';
import { useArena } from '@/components/providers/ArenaProvider';
import {
  filterScopeByCourse,
  getActiveCourses,
} from '@/lib/engine/courseManager';
import {
  interleaveQuestionsByType,
  matchesSelectedTopic,
  selectQuickBlitzQuestions,
} from '@/lib/engine/deckBuilder';
import {
  BLITZ_STAGE_ORDER,
  CONCEPT_STAGE_ORDER,
  deriveConceptTakeaway,
  inferConceptStage,
  pickNextChapterTopic,
  selectBlitzChapterArc,
  selectStandardChapterArcs,
} from '@/lib/engine/conceptArcEngine';
import { evaluateAnswer } from '@/lib/math/answerEvaluator';
import {
  awardSessionCompletionBond,
  formatXpRewardBadge,
} from '@/lib/engine/petEconomy';
import { recordAttemptAndUpdateStats } from '@/lib/engine/masteryCalculator';
import {
  loadArenaLaunchConfig,
  saveArenaLaunchConfig,
  type ArenaLaunchConfig,
} from '@/lib/engine/sessionConfig';
import { soundEngine, triggerHaptic } from '@/lib/audio/soundEngine';
import { useQuizKeyboardShortcuts } from '@/hooks/useQuizKeyboardShortcuts';
import {
  ComboFireHud,
  type TimeDeltaPopup,
} from '@/components/arena/ComboFireHud';
import { VictoryPetShowcase } from '@/components/pets/VictoryPetShowcase';
import { SessionCelebrationBanner } from '@/components/feedback/SessionCelebrationBanner';
import { useStudyFeedbackActions } from '@/components/feedback/StudyFeedbackContext';
import { PowerUpDock, type PowerUpCharges } from '@/components/arena/PowerUpDock';
import { QuizCard } from '@/components/arena/QuizCard';
import { BlitzChapterSelector } from '@/components/arena/BlitzChapterSelector';
import { ChapterEssenceBlueprint } from '@/components/arena/ChapterEssenceBlueprint';

const DiagnosticDrawer = dynamic(
  () =>
    import('@/components/arena/DiagnosticDrawer').then(
      (m) => m.DiagnosticDrawer
    ),
  { ssr: false }
);

const InlineQuestionEditor = dynamic(
  () =>
    import('@/components/academic/InlineQuestionEditor').then(
      (m) => m.InlineQuestionEditor
    ),
  { ssr: false }
);

const PdfSourceDrawer = dynamic(
  () =>
    import('@/components/academic/PdfSourceDrawer').then(
      (m) => m.PdfSourceDrawer
    ),
  { ssr: false }
);
import type {
  ArenaMode,
  MistakeRecord,
  OptionId,
  PowerUpType,
  QuestionRecord,
  StudySessionRecord,
  TopicRecord,
} from '@/types/arena';

interface ArenaDbSnapshot {
  allQuestions: QuestionRecord[];
  topics: TopicRecord[];
  activeMistakes: MistakeRecord[];
  documents: import('@/types/arena').DocumentRecord[];
  courses: import('@/types/arena').CourseRecord[];
  blitzHighScore: number;
}

function ArenaContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();
  const { activeCourseId } = useArena();
  const { triggerCorrectFeedback, triggerWrongFeedback } =
    useStudyFeedbackActions();

  const arenaData = useSafeLiveQuery<ArenaDbSnapshot | null>(
    async () => {
      const [allQuestions, topics, activeMistakes, documents, userStats] =
        await Promise.all([
          db.questions.toArray(),
          db.topics.toArray(),
          db.mistakes.where('status').notEqual('cleared').toArray(),
          db.documents.toArray(),
          db.userStats.get('singleton'),
        ]);
      return {
        allQuestions,
        topics,
        activeMistakes,
        documents,
        courses: getActiveCourses(userStats),
        blitzHighScore: userStats?.blitzHighScore ?? 0,
      };
    },
    [],
    null
  );

  const allQuestions = useMemo(
    () => arenaData?.allQuestions ?? [],
    [arenaData]
  );
  const topics = useMemo(() => arenaData?.topics ?? [], [arenaData]);
  const activeMistakes = useMemo(
    () => arenaData?.activeMistakes ?? [],
    [arenaData]
  );
  const blitzScopedQuestions = useMemo(() => {
    const base = allQuestions.filter((q) => !q.parentQuestionId);
    const scoped = filterScopeByCourse({
      activeCourseId,
      courses: arenaData?.courses ?? [],
      documents: arenaData?.documents ?? [],
      topics,
      questions: base,
      mistakes: [],
    });
    const pool = scoped.questions.length > 0 ? scoped.questions : base;
    const userQs = pool.filter((q) => !q.id.startsWith('q-demo-'));
    return userQs.length > 0 ? userQs : pool;
  }, [allQuestions, activeCourseId, arenaData?.courses, arenaData?.documents, topics]);

  const topicMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of topics) map.set(t.id, t.title);
    return map;
  }, [topics]);

  const [sessionId, setSessionId] = useState('');
  const [sessionStartedAt, setSessionStartedAt] = useState(0);
  const [sessionDurationMs, setSessionDurationMs] = useState(1000);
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
  const [lastXpBadge, setLastXpBadge] = useState<string | null>(null);
  const [isDiagnosticOpen, setIsDiagnosticOpen] = useState(false);
  const [hasOpenedDiagnostic, setHasOpenedDiagnostic] = useState(false);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isSourceOpen, setIsSourceOpen] = useState(false);

  const [score, setScore] = useState(0);
  const [sessionXpEarned, setSessionXpEarned] = useState(0);
  const [sessionPetBonusXp, setSessionPetBonusXp] = useState(0);
  const [sessionBondEarned, setSessionBondEarned] = useState(0);
  const [sessionBondLevelUp, setSessionBondLevelUp] = useState<string | null>(
    null
  );
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [missedQuestionIds, setMissedQuestionIds] = useState<string[]>([]);
  const [questionOutcomeMap, setQuestionOutcomeMap] = useState<
    Record<string, 'correct' | 'wrong'>
  >({});
  const [selectedBlitzTopicId, setSelectedBlitzTopicId] = useState<
    string | null
  >(null);
  const [blitzSpeedBonus, setBlitzSpeedBonus] = useState(0);
  const [sessionFinished, setSessionFinished] = useState(false);

  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [isFrozen, setIsFrozen] = useState(false);
  const [timeDelta, setTimeDelta] = useState<TimeDeltaPopup | null>(null);
  const [isNewBlitzRecord, setIsNewBlitzRecord] = useState(false);
  const [previousBlitzHighScore, setPreviousBlitzHighScore] = useState(0);

  const questionStartRef = useRef<number>(0);
  const sessionSavedRef = useRef(false);
  const initializedSearchRef = useRef<string | null>(null);
  const timeoutHandledRef = useRef(false);
  const blitzAdvanceTimerRef = useRef<number | null>(null);
  const timeDeltaTimerRef = useRef<number | null>(null);
  const advanceQuestionRef = useRef<() => void>(() => {});
  const latestMetricsRef = useRef({
    correctCount: 0,
    answeredCount: 0,
    maxCombo: 0,
    score: 0,
    secondsLeft: 60,
  });

  const clearBlitzTimers = useCallback(() => {
    if (blitzAdvanceTimerRef.current !== null) {
      window.clearTimeout(blitzAdvanceTimerRef.current);
      blitzAdvanceTimerRef.current = null;
    }
    if (timeDeltaTimerRef.current !== null) {
      window.clearTimeout(timeDeltaTimerRef.current);
      timeDeltaTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearBlitzTimers();
  }, [clearBlitzTimers]);

  // Khởi tạo bộ câu hỏi cho trận đấu khi đồng thời cả questions, topics và mistakes sẵn sàng
  useEffect(() => {
    if (!arenaData) return;
    if (initializedSearchRef.current === searchKey && deckIds !== null) return;
    initializedSearchRef.current = searchKey;

    const queryMode = searchParams.get('mode') as ArenaMode | null;
    const queryTopic = searchParams.get('topic');
    const saved = loadArenaLaunchConfig();

    const effectiveMode: ArenaMode =
      queryMode ?? saved?.mode ?? 'standard';
    const usableSaved =
      saved && (!queryMode || saved.mode === queryMode) ? saved : null;

    const config: ArenaLaunchConfig = usableSaved ?? {
      mode: effectiveMode,
      pace: 'exam_pressure',
      secondsPerQuestion: 45,
      topicIds: queryTopic ? [queryTopic] : [],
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

    const validTopicIds = new Set(topics.map((t) => t.id));
    let pool: QuestionRecord[] = [];
    let resolvedBlitzTopic: string | null = null;
    if (config.mode === 'redemption') {
      const targetIds =
        config.questionIds && config.questionIds.length > 0
          ? config.questionIds
          : activeMistakes.map((m) => m.questionId);
      pool = interleaveQuestionsByType(
        allQuestions.filter((q) => targetIds.includes(q.id))
      );
    } else if (config.mode === 'blitz') {
      if (queryTopic && validTopicIds.has(queryTopic)) {
        resolvedBlitzTopic = queryTopic;
        const arc = selectBlitzChapterArc({
          topicId: queryTopic,
          questions: allQuestions,
          targetCount: 6,
        });
        pool =
          arc.length > 0 ? arc : selectQuickBlitzQuestions(blitzScopedQuestions);
      } else {
        // Show 1-tap chapter selector first in Blitz mode
        resolvedBlitzTopic = null;
        pool = [];
      }
    } else if (config.mode === 'standard') {
      const filtered = allQuestions.filter((q) => {
        if (q.parentQuestionId) return false;
        const topicOk = matchesSelectedTopic(q, config.topicIds, validTopicIds);
        const diffOk = config.difficulties.includes(q.difficulty);
        const typeOk = config.questionTypes.includes(q.type);
        const feynmanOk = !config.feynmanOnly || q.isFeynmanCheck;
        return topicOk && diffOk && typeOk && feynmanOk;
      });
      pool = selectStandardChapterArcs({
        topics,
        selectedTopicIds: config.topicIds,
        questions: filtered,
        perChapterCap: config.questionsPerChapter ?? 10,
      });
    } else {
      const filtered = allQuestions.filter((q) => {
        if (q.parentQuestionId) return false;
        const topicOk = matchesSelectedTopic(q, config.topicIds, validTopicIds);
        const diffOk = config.difficulties.includes(q.difficulty);
        const typeOk = config.questionTypes.includes(q.type);
        const feynmanOk = !config.feynmanOnly || q.isFeynmanCheck;
        return topicOk && diffOk && typeOk && feynmanOk;
      });
      pool = interleaveQuestionsByType(filtered);
    }

    clearBlitzTimers();
    sessionSavedRef.current = false;
    timeoutHandledRef.current = false;
    latestMetricsRef.current = {
      correctCount: 0,
      answeredCount: 0,
      maxCombo: 0,
      score: 0,
      secondsLeft: 60,
    };
    setSessionId(createId('sess'));
    setSessionStartedAt(Date.now());
    setSessionDurationMs(1000);
    setSelectedBlitzTopicId(resolvedBlitzTopic);
    setDeckIds(pool.map((q) => q.id));
    setCurrentIndex(0);
    setSelectedIds([]);
    setShortAnswerText('');
    setEliminatedIds([]);
    setActivePowerUps([]);
    setSubmitted(false);
    setLastIsCorrect(null);
    setLastPoints(0);
    setLastXpBadge(null);
    setIsDiagnosticOpen(false);
    setHasOpenedDiagnostic(false);
    setIsEditorOpen(false);
    setIsSourceOpen(false);
    setScore(0);
    setSessionXpEarned(0);
    setSessionPetBonusXp(0);
    setSessionBondEarned(0);
    setSessionBondLevelUp(null);
    setCombo(0);
    setMaxCombo(0);
    setCorrectCount(0);
    setAnsweredCount(0);
    setMissedQuestionIds([]);
    setQuestionOutcomeMap({});
    setBlitzSpeedBonus(0);
    setSessionFinished(false);
    setIsFrozen(false);
    setTimeDelta(null);
    setIsNewBlitzRecord(false);
    setPreviousBlitzHighScore(arenaData.blitzHighScore);
    questionStartRef.current = Date.now();

    if (config.mode === 'blitz') {
      setSecondsLeft(resolvedBlitzTopic ? 60 : null);
    } else if (config.mode === 'sudden_death') {
      setSecondsLeft(90);
    } else if (config.pace === 'exam_pressure') {
      setSecondsLeft(config.secondsPerQuestion);
    } else {
      setSecondsLeft(null);
    }
  }, [
    arenaData,
    deckIds,
    allQuestions,
    topics,
    activeMistakes,
    searchParams,
    searchKey,
    clearBlitzTimers,
    blitzScopedQuestions,
  ]);

  const deckQuestions = useMemo(() => {
    if (!deckIds) return [];
    const byId = new Map(allQuestions.map((q) => [q.id, q]));
    return deckIds
      .map((id) => byId.get(id))
      .filter((q): q is QuestionRecord => Boolean(q));
  }, [deckIds, allQuestions]);

  const currentQuestion =
    deckQuestions.length > 0 ? (deckQuestions[currentIndex] ?? null) : null;

  const finalizeSession = useCallback(
    async (
      finalCorrect: number,
      finalTotal: number,
      finalMaxCombo: number,
      finalScore: number
    ) => {
      if (sessionSavedRef.current || !launchConfig) return;
      sessionSavedRef.current = true;
      clearBlitzTimers();
      setSessionFinished(true);

      const durationMs = Math.max(1000, Date.now() - sessionStartedAt);
      setSessionDurationMs(durationMs);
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

      if (launchConfig.mode === 'blitz') {
        const stats = await ensureUserStats();
        const prevHigh = stats.blitzHighScore ?? 0;
        setPreviousBlitzHighScore(prevHigh);
        if (finalScore > prevHigh && finalScore > 0) {
          await db.userStats.update('singleton', {
            blitzHighScore: finalScore,
            updatedAt: Date.now(),
          });
          setIsNewBlitzRecord(true);
          soundEngine.playNewRecord();
        }
      }

      if (finalTotal > 0) {
        const bondRes = await awardSessionCompletionBond(10);
        if (bondRes.bondDelta > 0) {
          setSessionBondEarned((b) => b + bondRes.bondDelta);
        }
        if (bondRes.nextTierLabel) {
          setSessionBondLevelUp(bondRes.nextTierLabel);
        }
      }

      scheduleBackgroundCloudSync();
    },
    [launchConfig, sessionId, sessionStartedAt, clearBlitzTimers]
  );

  const showBlitzTimeDelta = useCallback((deltaText: '+5s' | '-3s') => {
    if (timeDeltaTimerRef.current !== null) {
      window.clearTimeout(timeDeltaTimerRef.current);
    }
    setTimeDelta({ id: Date.now(), text: deltaText });
    timeDeltaTimerRef.current = window.setTimeout(() => {
      timeDeltaTimerRef.current = null;
      setTimeDelta(null);
    }, 850);
  }, []);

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

      const {
        pointsEarned,
        xpEarned,
        bonusXpFromPet,
        totalPetBonusPct,
        xpReason,
        bondDelta,
        bondLeveledUpTo,
      } = await recordAttemptAndUpdateStats({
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

      if (bondDelta > 0) {
        setSessionBondEarned((b) => b + bondDelta);
      }
      if (bondLeveledUpTo) {
        setSessionBondLevelUp(bondLeveledUpTo);
      }
      if (bonusXpFromPet > 0) {
        setSessionPetBonusXp((x) => x + bonusXpFromPet);
      }

      setSubmitted(true);
      setLastIsCorrect(evalResult.isCorrect);
      setLastPoints(pointsEarned);
      setLastXpBadge(
        evalResult.isCorrect
          ? formatXpRewardBadge(xpEarned, xpReason, totalPetBonusPct)
          : null
      );
      const nextAnswered = answeredCount + 1;
      setAnsweredCount(nextAnswered);

      const nextScore = Math.max(0, score + pointsEarned);
      const nextCorrect = evalResult.isCorrect ? correctCount + 1 : correctCount;
      const nextSeconds =
        launchConfig.mode === 'blitz' && secondsLeft !== null
          ? evalResult.isCorrect
            ? secondsLeft + 5
            : Math.max(0, secondsLeft - 3)
          : (secondsLeft ?? 0);

      latestMetricsRef.current = {
        correctCount: nextCorrect,
        answeredCount: nextAnswered,
        maxCombo: nextMaxCombo,
        score: nextScore,
        secondsLeft: nextSeconds,
      };

      setScore(nextScore);
      setCombo(nextCombo);
      setMaxCombo(nextMaxCombo);
      setQuestionOutcomeMap((prev) => ({
        ...prev,
        [currentQuestion.id]: evalResult.isCorrect ? 'correct' : 'wrong',
      }));

      if (evalResult.isCorrect) {
        setCorrectCount(nextCorrect);
        setSessionXpEarned((x) => x + xpEarned);
        triggerCorrectFeedback(xpEarned);
        triggerHaptic(15);
        soundEngine.playCorrect(nextCombo);
        if (nextCombo === 5) {
          soundEngine.playOnFire();
        }
        if (nextCombo === 3 || nextCombo === 5 || nextCombo === 7) {
          void confetti({
            particleCount: 55,
            spread: 60,
            origin: { y: 0.7 },
          });
        }
        if (launchConfig.mode === 'blitz') {
          setSecondsLeft((prev) => (prev !== null ? prev + 5 : prev));
          showBlitzTimeDelta('+5s');
          blitzAdvanceTimerRef.current = window.setTimeout(() => {
            blitzAdvanceTimerRef.current = null;
            advanceQuestionRef.current();
          }, 950);
        } else if (launchConfig.mode === 'sudden_death') {
          setSecondsLeft((prev) => (prev !== null ? prev + 3 : prev));
        }
      } else {
        triggerWrongFeedback();
        triggerHaptic([20, 30, 20]);
        soundEngine.playWrong();
        setMissedQuestionIds((prev) =>
          prev.includes(currentQuestion.id)
            ? prev
            : [...prev, currentQuestion.id]
        );
        if (launchConfig.mode === 'blitz') {
          setSecondsLeft((prev) =>
            prev !== null ? Math.max(0, prev - 3) : prev
          );
          showBlitzTimeDelta('-3s');
          blitzAdvanceTimerRef.current = window.setTimeout(() => {
            blitzAdvanceTimerRef.current = null;
            advanceQuestionRef.current();
          }, 1400);
        } else {
          setHasOpenedDiagnostic(true);
          setIsDiagnosticOpen(true);
          if (launchConfig.mode === 'sudden_death') {
            setSecondsLeft((prev) =>
              prev !== null ? Math.max(0, prev - 5) : prev
            );
          }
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
      answeredCount,
      correctCount,
      secondsLeft,
      score,
      showBlitzTimeDelta,
      triggerCorrectFeedback,
      triggerWrongFeedback,
    ]
  );

  const hasRemainingSeconds = secondsLeft !== null && secondsLeft > 0;
  const isTimerRunning =
    !sessionFinished &&
    hasRemainingSeconds &&
    !isFrozen &&
    Boolean(launchConfig) &&
    Boolean(currentQuestion) &&
    (launchConfig?.mode === 'sudden_death' ||
      launchConfig?.mode === 'blitz' ||
      !submitted);

  useEffect(() => {
    if (hasRemainingSeconds) {
      timeoutHandledRef.current = false;
    }
  }, [hasRemainingSeconds]);

  // Đồng hồ đếm ngược thuần React 19 (không side-effect trong state updater)
  useEffect(() => {
    if (!isTimerRunning) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => (prev === null ? null : Math.max(0, prev - 1)));
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isTimerRunning]);

  // Xử lý hết giờ tập trung ở effect riêng để tránh chạy đúp trong StrictMode
  useEffect(() => {
    if (
      secondsLeft !== 0 ||
      sessionFinished ||
      !launchConfig ||
      !currentQuestion ||
      timeoutHandledRef.current
    ) {
      return;
    }
    timeoutHandledRef.current = true;
    if (
      launchConfig.mode === 'sudden_death' ||
      launchConfig.mode === 'blitz'
    ) {
      void finalizeSession(correctCount, answeredCount, maxCombo, score);
    } else if (!submitted) {
      void submitAnswer([], true);
    }
  }, [
    secondsLeft,
    sessionFinished,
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
    if (blitzAdvanceTimerRef.current !== null) {
      window.clearTimeout(blitzAdvanceTimerRef.current);
      blitzAdvanceTimerRef.current = null;
    }

    if (currentIndex + 1 >= deckQuestions.length) {
      soundEngine.playClick();
      if (launchConfig?.mode === 'blitz') {
        const metrics = latestMetricsRef.current;
        const speedBonus = Math.max(0, metrics.secondsLeft) * 10;
        const finalScoreWithBonus = metrics.score + speedBonus;
        setBlitzSpeedBonus(speedBonus);
        setScore(finalScoreWithBonus);
        void finalizeSession(
          metrics.correctCount,
          metrics.answeredCount,
          metrics.maxCombo,
          finalScoreWithBonus
        );
        return;
      }
      void finalizeSession(correctCount, answeredCount, maxCombo, score);
      return;
    }

    if (launchConfig?.mode !== 'blitz') {
      soundEngine.playClick();
    }
    setCurrentIndex((i) => i + 1);
    setSelectedIds([]);
    setShortAnswerText('');
    setEliminatedIds([]);
    setActivePowerUps([]);
    setSubmitted(false);
    setLastIsCorrect(null);
    setLastPoints(0);
    setLastXpBadge(null);
    setIsDiagnosticOpen(false);
    setHasOpenedDiagnostic(false);
    setIsSourceOpen(false);
    setIsFrozen(false);
    timeoutHandledRef.current = false;
    questionStartRef.current = Date.now();

    if (
      launchConfig &&
      launchConfig.mode !== 'sudden_death' &&
      launchConfig.mode !== 'blitz'
    ) {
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

  useEffect(() => {
    advanceQuestionRef.current = handleNextQuestion;
  }, [handleNextQuestion]);

  const startBlitzTopic = useCallback(
    (topicId: string) => {
      clearBlitzTimers();
      soundEngine.playPowerUp();
      const arc = selectBlitzChapterArc({
        topicId,
        questions: allQuestions,
        targetCount: 6,
      });
      const pool =
        arc.length > 0 ? arc : selectQuickBlitzQuestions(blitzScopedQuestions);

      const nextConfig: ArenaLaunchConfig = {
        mode: 'blitz',
        pace: 'exam_pressure',
        secondsPerQuestion: 60,
        topicIds: [topicId],
        difficulties: [1, 2, 3],
        questionTypes: ['single_choice', 'multi_choice', 'short_answer', 'spot_the_error'],
        feynmanOnly: false,
        createdAt: Date.now(),
      };
      saveArenaLaunchConfig(nextConfig);

      sessionSavedRef.current = false;
      timeoutHandledRef.current = false;
      latestMetricsRef.current = {
        correctCount: 0,
        answeredCount: 0,
        maxCombo: 0,
        score: 0,
        secondsLeft: 60,
      };
      setLaunchConfig(nextConfig);
      setSelectedBlitzTopicId(topicId);
      setSessionId(createId('sess'));
      setSessionStartedAt(Date.now());
      setSessionDurationMs(1000);
      setDeckIds(pool.map((q) => q.id));
      setCurrentIndex(0);
      setSelectedIds([]);
      setShortAnswerText('');
      setEliminatedIds([]);
      setActivePowerUps([]);
      setSubmitted(false);
      setLastIsCorrect(null);
      setLastPoints(0);
      setLastXpBadge(null);
      setIsDiagnosticOpen(false);
      setHasOpenedDiagnostic(false);
      setScore(0);
      setSessionXpEarned(0);
      setBlitzSpeedBonus(0);
      setCombo(0);
      setMaxCombo(0);
      setCorrectCount(0);
      setAnsweredCount(0);
      setMissedQuestionIds([]);
      setQuestionOutcomeMap({});
      setSessionFinished(false);
      setSecondsLeft(60);
      setIsFrozen(false);
      setTimeDelta(null);
      setIsNewBlitzRecord(false);
      questionStartRef.current = Date.now();
    },
    [allQuestions, blitzScopedQuestions, clearBlitzTimers]
  );

  const restartBlitz = useCallback(() => {
    if (selectedBlitzTopicId) {
      startBlitzTopic(selectedBlitzTopicId);
      return;
    }
    clearBlitzTimers();
    soundEngine.playPowerUp();
    const pool = selectQuickBlitzQuestions(blitzScopedQuestions);

    sessionSavedRef.current = false;
    timeoutHandledRef.current = false;
    latestMetricsRef.current = {
      correctCount: 0,
      answeredCount: 0,
      maxCombo: 0,
      score: 0,
      secondsLeft: 60,
    };
    setSessionId(createId('sess'));
    setSessionStartedAt(Date.now());
    setSessionDurationMs(1000);
    setDeckIds(pool.map((q) => q.id));
    setCurrentIndex(0);
    setSelectedIds([]);
    setShortAnswerText('');
    setEliminatedIds([]);
    setActivePowerUps([]);
    setSubmitted(false);
    setLastIsCorrect(null);
    setLastPoints(0);
    setLastXpBadge(null);
    setIsDiagnosticOpen(false);
    setHasOpenedDiagnostic(false);
    setScore(0);
    setSessionXpEarned(0);
    setBlitzSpeedBonus(0);
    setCombo(0);
    setMaxCombo(0);
    setCorrectCount(0);
    setAnsweredCount(0);
    setMissedQuestionIds([]);
    setQuestionOutcomeMap({});
    setSessionFinished(false);
    setSecondsLeft(60);
    setIsFrozen(false);
    setTimeDelta(null);
    setIsNewBlitzRecord(false);
    questionStartRef.current = Date.now();
  }, [selectedBlitzTopicId, startBlitzTopic, blitzScopedQuestions, clearBlitzTimers]);

  const startStandardChapterDrill = useCallback(
    (topicId: string) => {
      soundEngine.playPowerUp();
      const nextConfig: ArenaLaunchConfig = {
        mode: 'standard',
        pace: 'deep_reflection',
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
        questionsPerChapter: 10,
        createdAt: Date.now(),
      };
      saveArenaLaunchConfig(nextConfig);
      router.push(`/arena?mode=standard&topic=${encodeURIComponent(topicId)}`);
    },
    [router]
  );

  useEffect(() => {
    if (
      !sessionFinished ||
      launchConfig?.mode !== 'blitz' ||
      isEditorOpen
    ) {
      return;
    }
    const onReplayKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key.toUpperCase() === 'R') {
        e.preventDefault();
        restartBlitz();
      }
    };
    window.addEventListener('keydown', onReplayKey);
    return () => window.removeEventListener('keydown', onReplayKey);
  }, [sessionFinished, launchConfig?.mode, isEditorOpen, restartBlitz]);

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

  useQuizKeyboardShortcuts({
    disabled: sessionFinished,
    submitted,
    isEditorOpen,
    currentQuestion,
    selectedIdsLength: selectedIds.length,
    eliminatedIds,
    onNext: handleNextQuestion,
    onSubmit: submitAnswer,
    onToggleOption: handleToggleOption,
    onOpenEditor: () => setIsEditorOpen(true),
    onHint: () => handleUsePowerUp('hint'),
  });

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
    timeoutHandledRef.current = false;
    setSessionId(createId('sess'));
    setSessionStartedAt(Date.now());
    setSessionDurationMs(1000);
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
    setLastXpBadge(null);
    setIsDiagnosticOpen(false);
    setHasOpenedDiagnostic(false);
    setScore(0);
    setSessionXpEarned(0);
    setSessionPetBonusXp(0);
    setSessionBondEarned(0);
    setSessionBondLevelUp(null);
    setCombo(0);
    setMaxCombo(0);
    setCorrectCount(0);
    setAnsweredCount(0);
    setMissedQuestionIds([]);
    setSessionFinished(false);
    setSecondsLeft(null);
    setIsFrozen(false);
    timeoutHandledRef.current = false;
    questionStartRef.current = Date.now();
  };

  if (arenaData === null || deckIds === null) {
    return (
      <div className="rounded-3xl border-2 border-[#18181B] bg-white p-8 text-center text-sm font-bold text-[#18181B] shadow-tactile">
        Đang chuẩn bị đấu trường từ IndexedDB...
      </div>
    );
  }

  if (launchConfig?.mode === 'blitz' && !selectedBlitzTopicId && !sessionFinished) {
    const scopedForBlitz = filterScopeByCourse({
      activeCourseId,
      courses: arenaData.courses,
      documents: arenaData.documents,
      topics,
      questions: allQuestions.filter((q) => !q.parentQuestionId),
      mistakes: [],
    });
    return (
      <BlitzChapterSelector
        documents={
          scopedForBlitz.documents.length > 0
            ? scopedForBlitz.documents
            : arenaData.documents
        }
        topics={
          scopedForBlitz.topics.length > 0 ? scopedForBlitz.topics : topics
        }
        questions={allQuestions}
        highScore={arenaData.blitzHighScore}
        onSelectTopic={startBlitzTopic}
      />
    );
  }

  if (deckQuestions.length === 0) {
    const backHref =
      launchConfig?.mode === 'sudden_death'
        ? '/lobby?focus=sudden_death'
        : '/lobby';
    return (
      <div className="mx-auto max-w-xl rounded-3xl border-2 border-[#18181B] bg-white p-6 text-center shadow-tactile">
        <h1 className="text-lg font-black text-[#18181B]">
          {launchConfig?.topicIds.length === 0
            ? 'Bạn chưa chọn chương hoặc tài liệu nào để luyện'
            : 'Không có câu hỏi nào khớp bộ lọc hiện tại'}
        </h1>
        <p className="mt-2 text-xs font-medium text-[#52525B]">
          Hãy mở Sảnh Đấu để tick chọn từng tài liệu/chương và các định dạng
          câu hỏi muốn làm trước khi bắt đầu.
        </p>
        <Link
          href={backHref}
          className="mt-4 inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#2563EB] px-4 py-2 text-xs font-black text-white shadow-tactile-sm"
        >
          <Swords className="h-4 w-4" />
          Chọn Chương &amp; Định Dạng Ngay
        </Link>
      </div>
    );
  }

  if (sessionFinished) {
    const accuracy =
      answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
    const elapsedMinutes = Math.max(0.1, sessionDurationMs / 60000);
    const speedPerMin = Math.round((answeredCount / elapsedMinutes) * 10) / 10;
    const isBlitzSummary = launchConfig?.mode === 'blitz';
    const isConceptArcSummary =
      isBlitzSummary || launchConfig?.mode === 'standard';
    const activeSingleTopicId = isBlitzSummary
      ? selectedBlitzTopicId
      : launchConfig?.topicIds.length === 1
        ? launchConfig.topicIds[0]
        : null;
    const nextChapterTopic = activeSingleTopicId
      ? pickNextChapterTopic(topics, allQuestions, activeSingleTopicId)
      : null;
    const displayHighScore = Math.max(previousBlitzHighScore, score);
    const shouldCelebratePet =
      accuracy >= 70 || (isBlitzSummary && isNewBlitzRecord);

    return (
      <div
        data-testid="arena-summary"
        className="mx-auto max-w-3xl space-y-5 rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile-lg sm:p-6"
      >
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#FFBE0B] text-[#18181B] shadow-tactile-sm">
            {isBlitzSummary ? (
              <Zap className="h-8 w-8" />
            ) : (
              <Award className="h-8 w-8" />
            )}
          </div>

          {isBlitzSummary && isNewBlitzRecord ? (
            <div
              data-testid="blitz-new-record-badge"
              className="mb-2 inline-flex animate-bounce items-center gap-1 rounded-full border-2 border-[#18181B] bg-[#FFBE0B] px-3 py-1 text-xs font-black text-[#18181B] shadow-tactile-sm"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#EA580C]" />
              KỶ LỤC MỚI!
            </div>
          ) : null}

          <h1 className="text-2xl font-black text-[#18181B]">
            {isBlitzSummary
              ? 'Bảng Tổng Kết 60s Cấp Tốc'
              : 'Tổng Kết Trận Đấu'}
          </h1>
          <p className="mt-1 text-xs font-medium text-[#52525B]">
            {isBlitzSummary
              ? `Kỷ lục cao nhất: ${displayHighScore} điểm${blitzSpeedBonus > 0 ? ` (gồm +${blitzSpeedBonus} thưởng tốc độ)` : ''} · Đã lưu IndexedDB.`
              : 'Kết quả đã được ghi nhận vào IndexedDB & Bản đồ Nhiệt độ Thành thạo.'}
          </p>
        </div>

        <SessionCelebrationBanner
          xpEarned={sessionXpEarned}
          celebrationKey={`arena-${sessionId}`}
          title={
            isBlitzSummary && isNewBlitzRecord
              ? 'Phá Kỷ Lục 60s Cấp Tốc!'
              : isBlitzSummary
                ? 'Hoàn Thành 60s Cấp Tốc!'
                : 'Hoàn Thành Phiên Học!'
          }
          subtitle={`Đã làm ${answeredCount} câu · Đúng ${correctCount} câu (${accuracy}%)`}
        />

        {shouldCelebratePet ? (
          <VictoryPetShowcase
            suppressConfetti
            bondEarned={sessionBondEarned}
            bondLeveledUpTo={sessionBondLevelUp}
            bonusXpContributed={sessionPetBonusXp}
            contextHeadline={
              isBlitzSummary && isNewBlitzRecord
                ? 'Vừa phá kỷ lục 60s Cấp Tốc!'
                : undefined
            }
          />
        ) : null}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border-2 border-[#18181B] bg-[#FEF9C3] p-3 text-center">
            <div className="text-[11px] font-bold text-[#854D0E]">Tổng điểm</div>
            <div className="mt-1 font-mono text-xl font-black text-[#18181B]">
              {score}
            </div>
          </div>
          <div className="rounded-2xl border-2 border-[#18181B] bg-[#ECFDF5] p-3 text-center">
            <div className="text-[11px] font-bold text-[#065F46]">
              {isBlitzSummary ? 'Số câu đúng' : 'Chính xác'}
            </div>
            <div className="mt-1 font-mono text-xl font-black text-[#059669]">
              {isBlitzSummary
                ? `${correctCount}/${answeredCount}`
                : `${accuracy}% (${correctCount}/${answeredCount})`}
            </div>
          </div>
          <div className="rounded-2xl border-2 border-[#18181B] bg-[#FFF0E6] p-3 text-center">
            <div className="text-[11px] font-bold text-[#EA580C]">
              Combo dài nhất
            </div>
            <div className="mt-1 font-mono text-xl font-black text-[#EA580C]">
              <Flame className="mr-1 inline h-4 w-4 fill-current" />
              {maxCombo}
            </div>
          </div>
          <div className="rounded-2xl border-2 border-[#18181B] bg-[#EFF6FF] p-3 text-center">
            <div className="text-[11px] font-bold text-[#1D4ED8]">
              {isBlitzSummary ? 'Kỷ lục Blitz' : 'Tốc độ'}
            </div>
            <div className="mt-1 font-mono text-xl font-black text-[#2563EB]">
              {isBlitzSummary ? `${displayHighScore}` : `${speedPerMin} câu/p`}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {missedQuestionIds.length > 0 && !isBlitzSummary ? (
            <button
              type="button"
              onClick={startRedemptionWithMissed}
              className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#F43F5E] px-5 py-2.5 text-xs font-black text-white shadow-tactile-sm"
            >
              <ShieldAlert className="h-4 w-4" />
              Xóa Sổ {missedQuestionIds.length} Điểm Mù Vừa Sai
            </button>
          ) : null}

          {isBlitzSummary && selectedBlitzTopicId ? (
            <button
              type="button"
              onClick={() => startStandardChapterDrill(selectedBlitzTopicId)}
              data-testid="blitz-deep-dive-arena-btn"
              className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#2563EB] px-4 py-2.5 text-xs font-black text-white shadow-tactile-sm transition hover:brightness-105"
            >
              <Swords className="h-4 w-4" />
              Đào sâu Đấu Trường (10 câu)
            </button>
          ) : null}

          {nextChapterTopic ? (
            <button
              type="button"
              data-testid="next-chapter-btn"
              onClick={() => {
                if (isBlitzSummary) {
                  startBlitzTopic(nextChapterTopic.id);
                } else {
                  startStandardChapterDrill(nextChapterTopic.id);
                }
              }}
              className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#10B981] px-4 py-2.5 text-xs font-black text-[#18181B] shadow-tactile-sm transition hover:brightness-105"
            >
              Sang Chương Tiếp Theo
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : null}

          {isBlitzSummary ? (
            <>
              <button
                type="button"
                onClick={restartBlitz}
                data-testid="blitz-replay-btn"
                className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#FFBE0B] px-4 py-2.5 text-xs font-black text-[#18181B] shadow-tactile-sm transition hover:brightness-105"
              >
                <RotateCcw className="h-4 w-4" />
                Chơi lại (R)
              </button>
              <button
                type="button"
                data-testid="blitz-change-chapter-btn"
                onClick={() => {
                  clearBlitzTimers();
                  setSessionFinished(false);
                  setSelectedBlitzTopicId(null);
                  setDeckIds([]);
                  setSecondsLeft(null);
                }}
                className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-white px-4 py-2.5 text-xs font-black text-[#18181B] shadow-tactile-sm hover:bg-[#F4F4F5]"
              >
                Chọn chương khác
              </button>
            </>
          ) : (
            <Link
              href="/lobby"
              className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#2563EB] px-5 py-2.5 text-xs font-black text-white shadow-tactile-sm"
            >
              <RotateCcw className="h-4 w-4" />
              Chơi Ván Mới
            </Link>
          )}

          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] px-4 py-2.5 text-xs font-black text-[#18181B] shadow-tactile-sm"
          >
            {isBlitzSummary ? 'Về Dashboard' : 'Xem Bản Đồ Nhiệt'}
          </Link>
        </div>

        {isConceptArcSummary ? (
          <ChapterEssenceBlueprint
            questions={deckQuestions}
            topics={topics}
            outcomeMap={questionOutcomeMap}
            mode={isBlitzSummary ? 'blitz' : 'standard'}
          />
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={`mx-auto max-w-4xl space-y-4 transition ${
        combo >= 5 ? 'rounded-3xl ring-2 ring-[#F97316]/60 p-1 sm:p-2' : ''
      }`}
    >
      <ComboFireHud
        currentIndex={currentIndex}
        totalQuestions={deckQuestions.length}
        score={score}
        combo={combo}
        secondsLeft={secondsLeft}
        isFrozen={isFrozen}
        isSuddenDeath={launchConfig?.mode === 'sudden_death'}
        isBlitz={launchConfig?.mode === 'blitz'}
        timeDelta={timeDelta}
        conceptLadder={
          currentQuestion &&
          (launchConfig?.mode === 'blitz' ||
            launchConfig?.mode === 'standard')
            ? {
                stages:
                  launchConfig.mode === 'blitz'
                    ? BLITZ_STAGE_ORDER
                    : CONCEPT_STAGE_ORDER,
                currentStage: inferConceptStage(currentQuestion),
                mode: launchConfig.mode,
              }
            : undefined
        }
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
          xpRewardNote={lastXpBadge}
          doubleActive={activePowerUps.includes('double')}
          conceptStage={
            launchConfig?.mode === 'blitz' ||
            launchConfig?.mode === 'standard'
              ? inferConceptStage(currentQuestion)
              : undefined
          }
          conceptTakeawayLatex={
            launchConfig?.mode === 'blitz' ||
            launchConfig?.mode === 'standard'
              ? deriveConceptTakeaway(currentQuestion)
              : undefined
          }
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
                onClick={() => {
                  setHasOpenedDiagnostic(true);
                  setIsDiagnosticOpen(true);
                }}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#FFE4E6] px-4 py-3 text-xs font-black text-[#BE123C] shadow-tactile-sm hover:bg-[#FECDD3] sm:w-auto"
              >
                Phân tích &amp; Sửa lỗi
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleNextQuestion}
              data-testid="next-question-btn"
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#2563EB] px-6 py-3 text-sm font-black text-white shadow-tactile transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none sm:w-auto"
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

      {currentQuestion && (isDiagnosticOpen || hasOpenedDiagnostic) ? (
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
          onRedemptionCleared={(xp) => {
            setScore((s) => s + xp);
            setSessionXpEarned((x) => x + xp);
          }}
        />
      ) : null}

      {isEditorOpen && currentQuestion ? (
        <InlineQuestionEditor
          question={currentQuestion}
          isOpen={isEditorOpen}
          onClose={() => setIsEditorOpen(false)}
        />
      ) : null}

      {isSourceOpen && currentQuestion ? (
        <PdfSourceDrawer
          isOpen={isSourceOpen}
          documentId={currentQuestion.documentId}
          topicId={currentQuestion.topicId}
          initialPage={currentQuestion.sourcePage ?? 1}
          sectionTitle={currentQuestion.sourceSection}
          onClose={() => setIsSourceOpen(false)}
        />
      ) : null}

      <p className="text-center text-[11px] font-semibold text-[#52525B]">
        <Sparkles className="mr-1 inline h-3 w-3 text-[#D97706]" />
        Phím tắt: <kbd className="rounded border border-[#18181B] bg-white px-1.5 font-mono font-bold text-[#18181B]">1–4</kbd> hoặc{' '}
        <kbd className="rounded border border-[#18181B] bg-white px-1.5 font-mono font-bold text-[#18181B]">A–D</kbd> chọn đáp án ·{' '}
        <kbd className="rounded border border-[#18181B] bg-white px-1.5 font-mono font-bold text-[#18181B]">H</kbd> gợi ý bản chất ·{' '}
        <kbd className="rounded border border-[#18181B] bg-white px-1.5 font-mono font-bold text-[#18181B]">E</kbd> sửa trực tiếp ·{' '}
        <kbd className="rounded border border-[#18181B] bg-white px-1.5 font-mono font-bold text-[#18181B]">Enter</kbd> nộp / qua câu
      </p>
    </div>
  );
}

export default function ArenaPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-3xl border-2 border-[#18181B] bg-white p-8 text-center text-sm font-bold text-[#18181B]">
          Đang tải Đấu Trường Quizizz...
        </div>
      }
    >
      <ArenaContent />
    </Suspense>
  );
}

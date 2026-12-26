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
import { useSearchParams } from 'next/navigation';
import { useSafeLiveQuery } from '@/lib/db/hooks';
import { createId } from '@/lib/utils/id';
import {
  ArrowRight,
  Award,
  CheckSquare,
  Pencil,
  RotateCcw,
  ShieldAlert,
  Skull,
  Square,
  Swords,
} from 'lucide-react';
import { db, ensureUserStats } from '@/lib/db/dexie';
import { scheduleBackgroundCloudSync } from '@/lib/cloud/syncEngine';
import { useArena } from '@/components/providers/ArenaProvider';
import {
  ALL_COURSES_ID,
  filterScopeByCourse,
  getActiveCourses,
} from '@/lib/engine/courseManager';
import {
  interleaveBossQuestions,
  matchesSelectedTopic,
} from '@/lib/engine/deckBuilder';
import { evaluateAnswer } from '@/lib/math/answerEvaluator';
import {
  getComboMultiplier,
  recordAttemptAndUpdateStats,
} from '@/lib/engine/masteryCalculator';
import { loadArenaLaunchConfig } from '@/lib/engine/sessionConfig';
import { soundEngine, triggerHaptic } from '@/lib/audio/soundEngine';
import { useQuizKeyboardShortcuts } from '@/hooks/useQuizKeyboardShortcuts';
import {
  BossHealthBar,
  type BossDamagePopup,
} from '@/components/boss/BossHealthBar';
import { PlayerShieldHud } from '@/components/boss/PlayerShieldHud';
import { QuizCard } from '@/components/arena/QuizCard';
import {
  PowerUpDock,
  type PowerUpCharges,
} from '@/components/arena/PowerUpDock';
import { VictoryPetShowcase } from '@/components/pets/VictoryPetShowcase';
import { SessionCelebrationBanner } from '@/components/feedback/SessionCelebrationBanner';
import { useStudyFeedbackActions } from '@/components/feedback/StudyFeedbackContext';
import {
  formatXpRewardBadge,
  getEffectiveSpendableXp,
} from '@/lib/engine/petEconomy';
import {
  applyBondDeltaToStats,
  computePetAndCollectionBonus,
} from '@/lib/engine/petDepth';
import { DocumentChapterPicker } from '@/components/lobby/DocumentChapterPicker';
import { QuestionFormatSelector } from '@/components/lobby/QuestionFormatSelector';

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
  DifficultyTier,
  OptionId,
  PowerUpType,
  QuestionRecord,
  QuestionType,
  StudySessionRecord,
} from '@/types/arena';

const MAX_SHIELDS = 3;

const BOSS_DIFFICULTIES: Array<{ tier: DifficultyTier; label: string }> = [
  { tier: 1, label: 'Mức 1 · Nền tảng' },
  { tier: 2, label: 'Mức 2 · Giải nhanh' },
  { tier: 3, label: 'Mức 3 · Bẫy cuối kì' },
];

function BossBattleContent() {
  const searchParams = useSearchParams();
  const fromLobby = searchParams.get('from') === 'lobby';
  const { activeCourseId, setActiveCourseId } = useArena();
  const { triggerCorrectFeedback, triggerWrongFeedback } =
    useStudyFeedbackActions();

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
  const allQuestionsRaw = useSafeLiveQuery(() => db.questions.toArray(), [], []);
  const allQuestionsBase = useMemo(
    () => allQuestionsRaw.filter((q) => !q.parentQuestionId),
    [allQuestionsRaw]
  );
  const allTopics = useSafeLiveQuery(
    () => db.topics.orderBy('orderIndex').toArray(),
    [],
    []
  );

  const courses = useMemo(() => getActiveCourses(userStats), [userStats]);
  const scoped = useMemo(
    () =>
      filterScopeByCourse({
        activeCourseId,
        courses,
        documents: allDocuments,
        topics: allTopics,
        questions: allQuestionsBase,
        mistakes: [],
      }),
    [activeCourseId, courses, allDocuments, allTopics, allQuestionsBase]
  );
  const documents = scoped.documents;
  const topics = scoped.topics;
  const allQuestions = scoped.questions;

  const topicMap = useMemo(
    () => new Map(topics.map((t) => [t.id, t.title])),
    [topics]
  );
  const validTopicIds = useMemo(
    () => new Set(topics.map((t) => t.id)),
    [topics]
  );

  // Start with 0 files/chapters selected unless launched explicitly from /lobby?from=lobby
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([]);
  const [selectedDifficulties, setSelectedDifficulties] = useState<
    DifficultyTier[]
  >([2, 3]);
  const [selectedTypes, setSelectedTypes] = useState<QuestionType[]>([
    'single_choice',
    'multi_choice',
    'short_answer',
    'spot_the_error',
  ]);
  const [initializedTopics, setInitializedTopics] = useState(false);

  const [phase, setPhase] = useState<'setup' | 'battle' | 'victory' | 'defeat'>(
    'setup'
  );
  const [sessionId, setSessionId] = useState('');
  const [sessionStart, setSessionStart] = useState(0);
  const [deckIds, setDeckIds] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  const [bossMaxHp, setBossMaxHp] = useState(800);
  const [bossHp, setBossHp] = useState(800);
  const [hitKey, setHitKey] = useState(0);
  const [lastPopup, setLastPopup] = useState<BossDamagePopup | null>(null);
  const [shields, setShields] = useState(MAX_SHIELDS);

  const [selectedIds, setSelectedIds] = useState<OptionId[]>([]);
  const [shortAnswerText, setShortAnswerText] = useState('');
  const [eliminatedIds, setEliminatedIds] = useState<OptionId[]>([]);
  const [activePowerUps, setActivePowerUps] = useState<PowerUpType[]>([]);
  const [charges, setCharges] = useState<PowerUpCharges>({
    fifty_fifty: 2,
    hint: 3,
    freeze: 0,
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

  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [score, setScore] = useState(0);
  const [sessionXpEarned, setSessionXpEarned] = useState(0);
  const [sessionPetBonusXp, setSessionPetBonusXp] = useState(0);
  const [sessionBondEarned, setSessionBondEarned] = useState(0);
  const [sessionBondLevelUp, setSessionBondLevelUp] = useState<string | null>(
    null
  );
  const [correctCount, setCorrectCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);

  const questionStartRef = useRef<number>(0);
  const victoryTimerRef = useRef<number | null>(null);
  const bossSessionSavedRef = useRef(false);
  const prevCourseRef = useRef(activeCourseId);

  useEffect(() => {
    if (prevCourseRef.current !== activeCourseId) {
      prevCourseRef.current = activeCourseId;
      setSelectedTopicIds((prev) => prev.filter((id) => validTopicIds.has(id)));
    }
  }, [activeCourseId, validTopicIds]);

  useEffect(() => {
    return () => {
      if (victoryTimerRef.current !== null) {
        window.clearTimeout(victoryTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (initializedTopics) return;
    if (fromLobby) {
      const saved = loadArenaLaunchConfig();
      if (saved && saved.mode === 'boss') {
        setSelectedTopicIds(saved.topicIds);
        if (saved.questionTypes.length > 0) {
          setSelectedTypes(saved.questionTypes);
        }
      }
    }
    setInitializedTopics(true);
  }, [fromLobby, initializedTopics]);

  const bossTopicScoped = useMemo(() => {
    if (selectedTopicIds.length === 0) return [];
    return allQuestions.filter(
      (q) =>
        matchesSelectedTopic(q, selectedTopicIds, validTopicIds) &&
        selectedDifficulties.includes(q.difficulty)
    );
  }, [allQuestions, selectedTopicIds, validTopicIds, selectedDifficulties]);

  const formatCounts = useMemo<Record<QuestionType, number>>(() => {
    const counts: Record<QuestionType, number> = {
      single_choice: 0,
      multi_choice: 0,
      short_answer: 0,
      spot_the_error: 0,
    };
    for (const q of bossTopicScoped) {
      counts[q.type] = (counts[q.type] ?? 0) + 1;
    }
    return counts;
  }, [bossTopicScoped]);

  const bossPool = useMemo(() => {
    return bossTopicScoped.filter((q) => selectedTypes.includes(q.type));
  }, [bossTopicScoped, selectedTypes]);

  const deckQuestions = useMemo(() => {
    const map = new Map(allQuestions.map((q) => [q.id, q]));
    return deckIds
      .map((id) => map.get(id))
      .filter((q): q is QuestionRecord => Boolean(q));
  }, [deckIds, allQuestions]);

  const currentQuestion =
    deckQuestions.length > 0
      ? deckQuestions[currentIndex % deckQuestions.length]
      : null;

  const toggleDifficulty = (tier: DifficultyTier) => {
    soundEngine.playClick();
    setSelectedDifficulties((prev) => {
      if (prev.includes(tier)) {
        return prev.length === 1 ? prev : prev.filter((t) => t !== tier);
      }
      return [...prev, tier];
    });
  };

  const startBossBattle = () => {
    if (bossPool.length === 0) return;
    if (victoryTimerRef.current !== null) {
      window.clearTimeout(victoryTimerRef.current);
      victoryTimerRef.current = null;
    }
    bossSessionSavedRef.current = false;
    soundEngine.playPowerUp();
    const ordered = interleaveBossQuestions(bossPool);
    const computedMaxHp = Math.min(900, Math.max(420, ordered.length * 95));

    setSessionId(createId('boss'));
    setSessionStart(Date.now());
    setDeckIds(ordered.map((q) => q.id));
    setCurrentIndex(0);
    setBossMaxHp(computedMaxHp);
    setBossHp(computedMaxHp);
    setHitKey(0);
    setLastPopup(null);
    setShields(MAX_SHIELDS);
    setSelectedIds([]);
    setShortAnswerText('');
    setEliminatedIds([]);
    setActivePowerUps([]);
    setCharges({ fifty_fifty: 2, hint: 3, freeze: 0, double: 2 });
    setSubmitted(false);
    setLastIsCorrect(null);
    setLastPoints(0);
    setLastXpBadge(null);
    setIsDiagnosticOpen(false);
    setHasOpenedDiagnostic(false);
    setCombo(0);
    setMaxCombo(0);
    setScore(0);
    setSessionXpEarned(0);
    setSessionPetBonusXp(0);
    setSessionBondEarned(0);
    setSessionBondLevelUp(null);
    setCorrectCount(0);
    setAnsweredCount(0);
    questionStartRef.current = Date.now();
    setPhase('battle');
  };

  const finishBossSession = useCallback(
    async (
      outcome: 'victory' | 'defeat',
      finalCorrect: number,
      finalAnswered: number,
      finalMaxCombo: number,
      finalScore: number
    ) => {
      if (bossSessionSavedRef.current) return;
      bossSessionSavedRef.current = true;
      if (victoryTimerRef.current !== null) {
        window.clearTimeout(victoryTimerRef.current);
        victoryTimerRef.current = null;
      }

      const record: StudySessionRecord = {
        id: sessionId,
        mode: 'boss',
        topicIds: selectedTopicIds,
        totalQuestions: finalAnswered,
        correctCount: finalCorrect,
        maxCombo: finalMaxCombo,
        score: finalScore,
        bossDefeated: outcome === 'victory',
        durationMs: Math.max(1000, Date.now() - sessionStart),
        startedAt: sessionStart,
        completedAt: Date.now(),
      };
      await db.studySessions.put(record);

      if (outcome === 'victory') {
        await ensureUserStats();
        let victoryXp = 375;
        let victoryBonusXp = 0;
        let victoryBondDelta = 0;
        let victoryLevelUp: string | null = null;
        let victoryBonusPct = 0;

        await db.transaction('rw', db.userStats, async () => {
          const stats = await db.userStats.get('singleton');
          if (!stats) return;
          const now = Date.now();
          const petBonus = computePetAndCollectionBonus(stats, {
            activity: 'boss_victory',
            mode: 'boss',
          });
          const { finalXp, bonusXp } = petBonus.apply(375);
          const bondRes = applyBondDeltaToStats(stats, 15, {
            incrementSession: true,
            now,
          });
          victoryXp = finalXp;
          victoryBonusXp = bonusXp;
          victoryBonusPct = petBonus.totalBonusPct;
          victoryBondDelta = bondRes.bondDelta;
          victoryLevelUp = bondRes.nextTierLabel;

          await db.userStats.update('singleton', {
            bossesDefeated: stats.bossesDefeated + 1,
            totalXp: stats.totalXp + finalXp,
            spendableXp: getEffectiveSpendableXp(stats) + finalXp,
            petBonds: bondRes.nextPetBonds,
            lastStudyAt: now,
            updatedAt: now,
          });
        });

        setSessionXpEarned((x) => x + victoryXp);
        if (victoryBonusXp > 0) {
          setSessionPetBonusXp((x) => x + victoryBonusXp);
        }
        if (victoryBondDelta > 0) {
          setSessionBondEarned((b) => b + victoryBondDelta);
        }
        if (victoryLevelUp) {
          setSessionBondLevelUp(victoryLevelUp);
        }
        triggerCorrectFeedback(victoryXp, {
          label:
            victoryBonusPct > 0
              ? `+${victoryXp} XP (Hạ Boss) · 🐾 +${victoryBonusPct}%`
              : `+${victoryXp} XP (Hạ Boss)`,
        });
      } else if (finalAnswered > 0) {
        await ensureUserStats();
        let defeatBondDelta = 0;
        let defeatLevelUp: string | null = null;
        await db.transaction('rw', db.userStats, async () => {
          const stats = await db.userStats.get('singleton');
          if (!stats) return;
          const bondRes = applyBondDeltaToStats(stats, 6, {
            incrementSession: true,
            now: Date.now(),
          });
          defeatBondDelta = bondRes.bondDelta;
          defeatLevelUp = bondRes.nextTierLabel;
          if (defeatBondDelta > 0) {
            await db.userStats.update('singleton', {
              petBonds: bondRes.nextPetBonds,
              updatedAt: Date.now(),
            });
          }
        });
        if (defeatBondDelta > 0) {
          setSessionBondEarned((b) => b + defeatBondDelta);
        }
        if (defeatLevelUp) {
          setSessionBondLevelUp(defeatLevelUp);
        }
      }
      scheduleBackgroundCloudSync();
      setPhase(outcome);
    },
    [sessionId, selectedTopicIds, sessionStart, triggerCorrectFeedback]
  );

  const submitAnswer = useCallback(
    async (overrideOptionIds?: OptionId[]) => {
      if (!currentQuestion || submitted || phase !== 'battle') return;

      const chosen = overrideOptionIds ?? selectedIds;
      const timeSpentMs = Math.max(400, Date.now() - questionStartRef.current);
      const evalRes = evaluateAnswer(currentQuestion, {
        selectedOptionIds: chosen,
        shortAnswerText,
      });

      const nextCombo = evalRes.isCorrect ? combo + 1 : 0;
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
        mode: 'boss',
        submittedOptionIds:
          currentQuestion.type === 'short_answer' ? undefined : chosen,
        submittedText:
          currentQuestion.type === 'short_answer' ? shortAnswerText : undefined,
        isCorrect: evalRes.isCorrect,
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
      setLastIsCorrect(evalRes.isCorrect);
      setLastPoints(pointsEarned);
      setLastXpBadge(
        evalRes.isCorrect
          ? formatXpRewardBadge(xpEarned, xpReason, totalPetBonusPct)
          : null
      );
      const nextAnswered = answeredCount + 1;
      setAnsweredCount(nextAnswered);
      const nextScore = Math.max(0, score + pointsEarned);
      setScore(nextScore);
      setCombo(nextCombo);
      setMaxCombo(nextMaxCombo);

      if (evalRes.isCorrect) {
        const nextCorrect = correctCount + 1;
        setCorrectCount(nextCorrect);
        setSessionXpEarned((x) => x + xpEarned);
        triggerCorrectFeedback(xpEarned);

        const baseDmg = currentQuestion.difficulty === 3 ? 160 : 120;
        const mult = getComboMultiplier(nextCombo);
        const doubleMult = activePowerUps.includes('double') ? 2 : 1;
        const dmg = Math.round(baseDmg * mult * doubleMult);
        const isCrit = mult >= 1.5 || doubleMult === 2;

        const nextHp = Math.max(0, bossHp - dmg);
        setBossHp(nextHp);
        setHitKey((k) => k + 1);
        setLastPopup({ id: Date.now(), amount: dmg, isCrit });
        triggerHaptic(15);
        soundEngine.playBossHit(isCrit);
        if (nextCombo === 5) {
          soundEngine.playOnFire();
        }

        if (nextHp <= 0) {
          if (victoryTimerRef.current !== null) {
            window.clearTimeout(victoryTimerRef.current);
          }
          victoryTimerRef.current = window.setTimeout(() => {
            victoryTimerRef.current = null;
            void finishBossSession(
              'victory',
              nextCorrect,
              nextAnswered,
              nextMaxCombo,
              nextScore + 150
            );
          }, 700);
        }
      } else {
        triggerWrongFeedback();
        triggerHaptic([20, 30, 20]);
        soundEngine.playWrong();
        const nextShields = Math.max(0, shields - 1);
        setShields(nextShields);
        setHasOpenedDiagnostic(true);
        setIsDiagnosticOpen(true);
      }
    },
    [
      currentQuestion,
      submitted,
      phase,
      selectedIds,
      shortAnswerText,
      combo,
      maxCombo,
      sessionId,
      activePowerUps,
      answeredCount,
      score,
      correctCount,
      bossHp,
      shields,
      finishBossSession,
      triggerCorrectFeedback,
      triggerWrongFeedback,
    ]
  );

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

  const handleNext = useCallback(() => {
    if (phase !== 'battle') return;
    if (shields <= 0) {
      void finishBossSession(
        'defeat',
        correctCount,
        answeredCount,
        maxCombo,
        score
      );
      return;
    }
    if (bossHp <= 0) {
      void finishBossSession(
        'victory',
        correctCount,
        answeredCount,
        maxCombo,
        score + 150
      );
      return;
    }
    soundEngine.playClick();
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
    questionStartRef.current = Date.now();
  }, [
    phase,
    shields,
    bossHp,
    finishBossSession,
    correctCount,
    answeredCount,
    maxCombo,
    score,
  ]);

  const handleUsePowerUp = useCallback(
    (type: PowerUpType) => {
      if (!currentQuestion || submitted || activePowerUps.includes(type)) return;
      if (charges[type] <= 0) return;

      soundEngine.playPowerUp();
      setCharges((prev) => ({ ...prev, [type]: prev[type] - 1 }));
      setActivePowerUps((prev) => [...prev, type]);

      if (type === 'fifty_fifty') {
        const wrong = currentQuestion.options
          .filter((o) => !currentQuestion.correctOptionIds.includes(o.id))
          .map((o) => o.id);
        setEliminatedIds(wrong.slice(0, 2));
      }
    },
    [currentQuestion, submitted, activePowerUps, charges]
  );

  useQuizKeyboardShortcuts({
    disabled: phase !== 'battle',
    submitted,
    isEditorOpen,
    currentQuestion,
    selectedIdsLength: selectedIds.length,
    eliminatedIds,
    onNext: handleNext,
    onSubmit: submitAnswer,
    onToggleOption: handleToggleOption,
    onOpenEditor: () => setIsEditorOpen(true),
    onHint: () => handleUsePowerUp('hint'),
  });

  if (phase === 'setup') {
    return (
      <div className="mx-auto max-w-5xl space-y-5">
        <section className="rounded-3xl border-2 border-[#18181B] bg-[#FFF1F3] p-5 shadow-tactile sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#F43F5E] text-white shadow-tactile-sm">
                <Skull className="h-7 w-7" />
              </div>
              <div>
                <h1 className="text-xl font-black text-[#18181B] sm:text-2xl">
                  Đấu Trùm Cuối Kì (Final Boss Battle)
                </h1>
                <p className="mt-1 text-xs font-medium leading-relaxed text-[#3F3F46] sm:text-sm">
                  Bấm chọn từng tài liệu/chương muốn tham chiến &amp; trộn nhiều
                  định dạng câu hỏi. Bạn có <strong>3 Khiên bảo vệ</strong> —
                  trả lời đúng để dồn Combo sát thương hạ Boss!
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
              HP Trùm dự kiến:{' '}
              <strong className="font-mono text-base font-black text-[#E11D48]">
                {bossPool.length > 0
                  ? `${Math.min(900, Math.max(420, bossPool.length * 95))} HP`
                  : '0 HP'}
              </strong>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <section className="rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile lg:col-span-6">
            <DocumentChapterPicker
              documents={documents}
              topics={topics}
              questions={allQuestions}
              selectedTopicIds={selectedTopicIds}
              onChangeSelected={setSelectedTopicIds}
              accent="coral"
              maxHeightClass="max-h-[400px]"
              hideEmptyDocs
            />
          </section>

          <section className="flex flex-col justify-between space-y-5 rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile lg:col-span-6">
            <div className="space-y-5">
              <div className="space-y-2">
                <h2 className="text-sm font-black text-[#18181B]">
                  2. Tầng Độ Khó Tham Chiến
                </h2>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {BOSS_DIFFICULTIES.map((item) => {
                    const active = selectedDifficulties.includes(item.tier);
                    return (
                      <button
                        key={item.tier}
                        type="button"
                        onClick={() => toggleDifficulty(item.tier)}
                        className={`flex items-center justify-between gap-2 rounded-2xl border-2 px-3 py-2.5 text-left text-xs font-extrabold transition ${
                          active
                            ? 'border-[#18181B] bg-[#FFE4E6] text-[#18181B] shadow-tactile-sm'
                            : 'border-[#D4D4D8] bg-[#FFFDF7] text-[#52525B]'
                        }`}
                      >
                        <span>{item.label}</span>
                        {active ? (
                          <CheckSquare className="h-4 w-4 shrink-0 text-[#F43F5E]" />
                        ) : (
                          <Square className="h-4 w-4 shrink-0 text-[#71717A]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t-2 border-[#18181B] pt-4">
                <QuestionFormatSelector
                  selectedTypes={selectedTypes}
                  onChangeTypes={setSelectedTypes}
                  formatCounts={formatCounts}
                  totalMatchedCount={bossPool.length}
                  hasSelectedTopics={selectedTopicIds.length > 0}
                  accent="coral"
                  heading="3. Chọn & Xen Kẽ Định Dạng Ra Đòn"
                />
              </div>
            </div>

            <div className="space-y-2 border-t-2 border-[#18181B] pt-4">
              <button
                type="button"
                disabled={bossPool.length === 0}
                onClick={startBossBattle}
                data-testid="start-boss-btn"
                className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#F43F5E] px-6 py-3.5 text-sm font-black text-white shadow-tactile transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Swords className="h-4 w-4" />
                {selectedTopicIds.length === 0
                  ? 'Hãy chọn ít nhất 1 chương để thách đấu'
                  : `Vào Trận Đấu Trùm (${bossPool.length} câu)`}
              </button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  if (phase === 'victory' || phase === 'defeat') {
    const isVictory = phase === 'victory';
    return (
      <div
        data-testid="boss-result-screen"
        className="mx-auto max-w-2xl space-y-5 rounded-3xl border-2 border-[#18181B] bg-white p-6 text-center shadow-tactile-lg"
      >
        <div
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#18181B] shadow-tactile-sm ${
            isVictory
              ? 'bg-[#10B981] text-[#18181B]'
              : 'bg-[#F43F5E] text-white'
          }`}
        >
          {isVictory ? (
            <Award className="h-9 w-9" />
          ) : (
            <ShieldAlert className="h-9 w-9" />
          )}
        </div>

        <h1 className="text-2xl font-black text-[#18181B]">
          {isVictory
            ? 'CHIẾN THẮNG! Đã Hạ Gục Trùm Cuối Kì!'
            : 'Vỡ Hết 3 Khiên — Cần Vá Lỗ Hổng Ngay!'}
        </h1>
        <p className="text-xs font-medium text-[#52525B]">
          {isVictory
            ? 'Thưởng thêm +375 XP (x2.5 Hạ Boss)! Dữ liệu thành thạo đã cập nhật lên Bản đồ Nhiệt.'
            : 'Các câu bạn làm sai đã được lưu tự động vào Kho Lỗi Sai để ôn tập lại.'}
        </p>

        <SessionCelebrationBanner
          xpEarned={sessionXpEarned}
          celebrationKey={`boss-${sessionId}-${phase}`}
          title={
            isVictory
              ? 'Hạ Gục Trùm Cuối Kì!'
              : 'Kết Thúc Trận Đấu Trùm!'
          }
          subtitle={
            isVictory
              ? 'Đã cộng thưởng +375 XP (x2.5 Hạ Boss) cùng XP từng đòn trúng!'
              : 'Mỗi đòn trúng đều đã cộng XP và câu sai đã lưu vào Kho Lỗi Sai.'
          }
        />

        {isVictory ? (
          <VictoryPetShowcase
            suppressConfetti
            bondEarned={sessionBondEarned}
            bondLeveledUpTo={sessionBondLevelUp}
            bonusXpContributed={sessionPetBonusXp}
            contextHeadline={
              shields === MAX_SHIELDS
                ? 'Hạ gục Trùm còn nguyên 3 Khiên!'
                : undefined
            }
          />
        ) : null}

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border-2 border-[#18181B] bg-[#ECFDF5] p-3">
            <div className="text-[11px] font-bold text-[#065F46]">Chính xác</div>
            <div className="mt-1 font-mono text-lg font-black text-[#059669]">
              {correctCount}/{answeredCount}
            </div>
          </div>
          <div className="rounded-2xl border-2 border-[#18181B] bg-[#FFF0E6] p-3">
            <div className="text-[11px] font-bold text-[#EA580C]">Max Combo</div>
            <div className="mt-1 font-mono text-lg font-black text-[#EA580C]">
              {maxCombo}
            </div>
          </div>
          <div className="rounded-2xl border-2 border-[#18181B] bg-[#FEF9C3] p-3">
            <div className="text-[11px] font-bold text-[#854D0E]">Điểm XP</div>
            <div className="mt-1 font-mono text-lg font-black text-[#18181B]">
              +{sessionXpEarned.toLocaleString('vi-VN')}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          {!isVictory ? (
            <Link
              href="/vault"
              className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#F43F5E] px-5 py-2.5 text-xs font-black text-white shadow-tactile-sm"
            >
              <ShieldAlert className="h-4 w-4" />
              Mở Kho Lỗi Sai &amp; Phục Thù
            </Link>
          ) : null}
          <button
            type="button"
            onClick={startBossBattle}
            className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#2563EB] px-5 py-2.5 text-xs font-black text-white shadow-tactile-sm"
          >
            <RotateCcw className="h-4 w-4" />
            Đánh Lại Trùm
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] px-4 py-2.5 text-xs font-black text-[#18181B] shadow-tactile-sm"
          >
            Về Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <BossHealthBar
        bossName="Đại Đế Bẫy Đề Thi Cuối Kì"
        currentHp={bossHp}
        maxHp={bossMaxHp}
        hitKey={hitKey}
        lastPopup={lastPopup}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex-1">
          <PlayerShieldHud
            shields={shields}
            maxShields={MAX_SHIELDS}
            combo={combo}
            score={score}
          />
        </div>
        <button
          type="button"
          onClick={() => setIsEditorOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-2xl border-2 border-[#18181B] bg-white px-3.5 py-3 text-xs font-black text-[#18181B] shadow-tactile-sm hover:bg-[#FEF3C7]"
        >
          <Pencil className="h-3.5 w-3.5 text-[#2563EB]" />
          <span>Sửa (E)</span>
        </button>
      </div>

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
              hasTimer={false}
              submitted={submitted}
              onUsePowerUp={handleUsePowerUp}
            />
          ) : null}
        </div>

        {submitted ? (
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            {!isDiagnosticOpen && bossHp > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setHasOpenedDiagnostic(true);
                  setIsDiagnosticOpen(true);
                }}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#FFE4E6] px-4 py-3 text-xs font-black text-[#BE123C] shadow-tactile-sm hover:bg-[#FECDD3] sm:w-auto"
              >
                Phân tích &amp; Lời giải
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleNext}
              data-testid="boss-next-btn"
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#2563EB] px-6 py-3 text-sm font-black text-white shadow-tactile transition active:translate-x-[2px] active:translate-y-[2px] active:shadow-none sm:w-auto"
            >
              <span>
                {shields <= 0
                  ? 'Hết Khiên — Xem Kết Quả'
                  : bossHp <= 0
                    ? 'Kết Liễu Boss'
                    : 'Đòn Tiếp Theo (Enter)'}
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
    </div>
  );
}

export default function BossPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-3xl border-2 border-[#18181B] bg-white p-8 text-center text-sm font-bold text-[#18181B]">
          Đang tải Đấu Trùm Cuối Kì...
        </div>
      }
    >
      <BossBattleContent />
    </Suspense>
  );
}

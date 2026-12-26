import { db, ensureUserStats, getTodayIsoDate } from '@/lib/db/dexie';
import { scheduleBackgroundCloudSync } from '@/lib/cloud/syncEngine';
import {
  calculateBalancedXpGain,
  getEffectiveSpendableXp,
  type XpBalanceReason,
} from '@/lib/engine/petEconomy';
import {
  applyBondDeltaToStats,
  computePetAndCollectionBonus,
} from '@/lib/engine/petDepth';
import { createId } from '@/lib/utils/id';
import type {
  ArenaMode,
  AttemptRecord,
  DifficultyTier,
  MistakeRecord,
  OptionId,
  PowerUpType,
  QuestionRecord,
  TopicRecord,
} from '@/types/arena';

export function getComboMultiplier(combo: number): number {
  if (combo >= 7) return 5;
  if (combo >= 5) return 3;
  if (combo >= 3) return 2;
  if (combo >= 2) return 1.5;
  return 1;
}

export function computeNextDailyStreak(
  lastStudyDate: string,
  currentDailyStreak: number,
  todayIso: string
): number {
  if (lastStudyDate === todayIso) {
    return Math.max(1, currentDailyStreak);
  }
  const match = todayIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const yesterday = new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3])
    );
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayIso = `${yesterday.getFullYear()}-${String(
      yesterday.getMonth() + 1
    ).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
    if (lastStudyDate === yesterdayIso) {
      return Math.max(1, currentDailyStreak) + 1;
    }
  }
  return 1;
}

export function calculateAttemptPoints(params: {
  isCorrect: boolean;
  difficulty: DifficultyTier;
  comboAfterAnswer: number;
  timeSpentMs: number;
  usedDoubleJeopardy: boolean;
}): number {
  const {
    isCorrect,
    difficulty,
    comboAfterAnswer,
    timeSpentMs,
    usedDoubleJeopardy,
  } = params;

  const base = difficulty === 3 ? 150 : difficulty === 2 ? 120 : 100;

  if (!isCorrect) {
    return usedDoubleJeopardy ? -Math.round(base * 0.5) : 0;
  }

  const multiplier = getComboMultiplier(comboAfterAnswer);
  const speedBonus =
    timeSpentMs < 8000 ? 40 : timeSpentMs < 16000 ? 20 : timeSpentMs < 28000 ? 10 : 0;

  const rawPoints = Math.round((base + speedBonus) * multiplier);
  return usedDoubleJeopardy ? rawPoints * 2 : rawPoints;
}

export async function recordAttemptAndUpdateStats(params: {
  sessionId: string;
  question: QuestionRecord;
  mode: ArenaMode;
  submittedOptionIds?: OptionId[];
  submittedText?: string;
  isCorrect: boolean;
  timeSpentMs: number;
  comboAfterAnswer: number;
  powerUpsUsed: PowerUpType[];
}): Promise<{
  pointsEarned: number;
  xpEarned: number;
  bonusXpFromPet: number;
  totalPetBonusPct: number;
  xpReason: XpBalanceReason;
  bondDelta: number;
  bondLeveledUpTo: string | null;
  attempt: AttemptRecord;
}> {
  const {
    sessionId,
    question,
    mode,
    submittedOptionIds,
    submittedText,
    isCorrect,
    timeSpentMs,
    comboAfterAnswer,
    powerUpsUsed,
  } = params;

  const usedDoubleJeopardy = powerUpsUsed.includes('double');
  const pointsEarned = calculateAttemptPoints({
    isCorrect,
    difficulty: question.difficulty,
    comboAfterAnswer,
    timeSpentMs,
    usedDoubleJeopardy,
  });

  const now = Date.now();
  const attempt: AttemptRecord = {
    id: createId('att'),
    sessionId,
    questionId: question.id,
    topicId: question.topicId,
    mode,
    submittedOptionIds,
    submittedText,
    isCorrect,
    timeSpentMs,
    comboAtAttempt: comboAfterAnswer,
    powerUpsUsed,
    pointsEarned,
    createdAt: now,
  };

  await ensureUserStats();
  let awardedXp = 0;
  let awardedBonusXpFromPet = 0;
  let awardedTotalPetBonusPct = 0;
  let awardedReason: XpBalanceReason = 'standard';
  let awardedBondDelta = 0;
  let awardedBondLevelUp: string | null = null;

  await db.transaction(
    'rw',
    [db.attempts, db.topics, db.mistakes, db.userStats],
    async () => {
      const [priorQuestionAttempts, existingMistake, topicBeforeUpdate] =
        await Promise.all([
          db.attempts.where('questionId').equals(question.id).toArray(),
          db.mistakes.where('questionId').equals(question.id).first(),
          db.topics.get(question.topicId),
        ]);

      const priorCorrectCount = priorQuestionAttempts.filter(
        (a) => a.isCorrect
      ).length;
      const isMistakeOrSrs = Boolean(
        existingMistake && existingMistake.status !== 'cleared'
      );

      await db.attempts.put(attempt);

      // 1. Cập nhật độ thành thạo & tốc độ phản xạ của Topic
      const topic = topicBeforeUpdate;
      if (topic) {
        const recentAttempts = await db.attempts
          .where('topicId')
          .equals(question.topicId)
          .toArray();
        const sortedRecent = recentAttempts
          .sort((a, b) => b.createdAt - a.createdAt)
          .slice(0, 12);

        let weightedCorrect = 0;
        let totalWeight = 0;
        sortedRecent.forEach((att, idx) => {
          const weight = idx < 5 ? 1.5 : 1.0;
          totalWeight += weight;
          if (att.isCorrect) weightedCorrect += weight;
        });

        const accuracyRatio = totalWeight > 0 ? weightedCorrect / totalWeight : 0;
        const nextTotalAttempts = topic.totalAttempts + 1;
        const nextAvgMs =
          topic.totalAttempts === 0
            ? timeSpentMs
            : Math.round(
                (topic.avgResponseMs * topic.totalAttempts + timeSpentMs) /
                  nextTotalAttempts
              );

        // Thưởng nhẹ tốc độ phản xạ dưới 25s
        const speedFactor =
          nextAvgMs <= 12000 ? 6 : nextAvgMs <= 25000 ? 3 : 0;
        const computedMastery = Math.max(
          5,
          Math.min(100, Math.round(accuracyRatio * 94 + (isCorrect ? speedFactor : 0)))
        );

        await db.topics.update(topic.id, {
          masteryScore: computedMastery,
          totalAttempts: nextTotalAttempts,
          avgResponseMs: nextAvgMs,
          updatedAt: now,
        });
      }

      // 2. Cập nhật UserStats (Total XP, Spendable XP chống farm, Best Combo, Daily Streak)
      const stats = await db.userStats.get('singleton');
      if (stats) {
        const today = getTodayIsoDate();
        const nextDailyStreak = computeNextDailyStreak(
          stats.lastStudyDate,
          stats.currentDailyStreak,
          today
        );
        const { xpEarned: baseXp, reason } = calculateBalancedXpGain({
          rawPoints: Math.max(0, pointsEarned),
          mode,
          isMistakeOrSrs,
          recentCorrectCountForQuestion: priorCorrectCount,
          topicMasteryScore: topic?.masteryScore ?? 0,
        });
        const petBonus = computePetAndCollectionBonus(stats, {
          activity: 'attempt',
          mode,
          isMistakeOrSrs,
          difficulty: question.difficulty,
          questionType: question.type,
          isFeynmanCheck: question.isFeynmanCheck,
          combo: comboAfterAnswer,
        });
        const { finalXp, bonusXp } = petBonus.apply(baseXp);
        const bondRes = applyBondDeltaToStats(stats, isCorrect ? 2 : 1, {
          now,
        });

        awardedXp = finalXp;
        awardedBonusXpFromPet = bonusXp;
        awardedTotalPetBonusPct = petBonus.totalBonusPct;
        awardedReason = reason;
        awardedBondDelta = bondRes.bondDelta;
        awardedBondLevelUp = bondRes.nextTierLabel;
        const currentSpendable = getEffectiveSpendableXp(stats);

        await db.userStats.update('singleton', {
          totalXp: Math.max(0, stats.totalXp + finalXp),
          spendableXp: Math.max(0, currentSpendable + finalXp),
          ownedPetIds: stats.ownedPetIds ?? [],
          equippedPetId: stats.equippedPetId ?? null,
          petBonds: bondRes.nextPetBonds,
          bestCombo: Math.max(stats.bestCombo, comboAfterAnswer),
          currentDailyStreak: nextDailyStreak,
          lastStudyDate: today,
          lastStudyAt: now,
          updatedAt: now,
        });
      }

      // 3. Cập nhật Kho Lỗi Sai (Mistake Vault) & SRS theo thời gian phản xạ

      if (!isCorrect) {
        const nextRecord: MistakeRecord = {
          id: existingMistake?.id ?? `mis-${question.id}`,
          questionId: question.id,
          topicId: question.topicId,
          documentId: question.documentId,
          wrongCount: (existingMistake?.wrongCount ?? 0) + 1,
          consecutiveCorrectToClear: 0,
          status: 'active',
          lastWrongOptionIds: submittedOptionIds,
          lastWrongText: submittedText,
          avgResponseMs: timeSpentMs,
          nextReviewAt: now + 1000 * 60 * 15, // Nhắc lại sau 15 phút
          lastMistakeAt: now,
          updatedAt: now,
        };
        await db.mistakes.put(nextRecord);
      } else if (existingMistake && existingMistake.status !== 'cleared') {
        const isSlowRecall = timeSpentMs > 20000;
        const nextStreak = isSlowRecall
          ? existingMistake.consecutiveCorrectToClear
          : existingMistake.consecutiveCorrectToClear + 1;
        const isCleared =
          !isSlowRecall && (nextStreak >= 2 || mode === 'redemption');
        const nextIntervalMs = isCleared
          ? 1000 * 60 * 60 * 24 * 7
          : isSlowRecall
            ? 1000 * 60 * 60 * 4
            : 1000 * 60 * 60 * 12;

        await db.mistakes.update(existingMistake.id, {
          consecutiveCorrectToClear: nextStreak,
          status: isCleared ? 'cleared' : 'reviewing',
          avgResponseMs: existingMistake.avgResponseMs
            ? Math.round((existingMistake.avgResponseMs + timeSpentMs) / 2)
            : timeSpentMs,
          nextReviewAt: now + nextIntervalMs,
          updatedAt: now,
        });
      } else if (isCorrect && timeSpentMs > 22000 && !existingMistake) {
        // Trả lời đúng nhưng quá chậm (>22s): đưa nhẹ vào hàng chờ ôn SRS
        await db.mistakes.put({
          id: `mis-${question.id}`,
          questionId: question.id,
          topicId: question.topicId,
          documentId: question.documentId,
          wrongCount: 1,
          consecutiveCorrectToClear: 1,
          status: 'reviewing',
          avgResponseMs: timeSpentMs,
          nextReviewAt: now + 1000 * 60 * 60 * 6,
          lastMistakeAt: now,
          updatedAt: now,
        });
      }
    }
  );

  scheduleBackgroundCloudSync();
  return {
    pointsEarned,
    xpEarned: awardedXp,
    bonusXpFromPet: awardedBonusXpFromPet,
    totalPetBonusPct: awardedTotalPetBonusPct,
    xpReason: awardedReason,
    bondDelta: awardedBondDelta,
    bondLeveledUpTo: awardedBondLevelUp,
    attempt,
  };
}

export function calculateExamReadiness(
  topics: TopicRecord[],
  activeMistakesCount: number
): number {
  if (topics.length === 0) return 0;
  const testedTopics = topics.filter((t) => t.totalAttempts > 0);
  if (testedTopics.length === 0) return 0;

  const avgMastery =
    topics.reduce((acc, t) => acc + t.masteryScore, 0) / topics.length;
  const coverageBonus = (testedTopics.length / topics.length) * 15;
  const mistakePenalty = Math.min(25, activeMistakesCount * 3.5);

  return Math.max(
    0,
    Math.min(100, Math.round(avgMastery * 0.85 + coverageBonus - mistakePenalty))
  );
}

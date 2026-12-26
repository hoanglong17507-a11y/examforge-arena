import Dexie, { type EntityTable } from 'dexie';
import {
  applyBondDeltaToStats,
  computePetAndCollectionBonus,
} from '@/lib/engine/petDepth';
import type {
  AttemptRecord,
  DocumentRecord,
  MistakeRecord,
  PdfBlobRecord,
  QuestionRecord,
  StudySessionRecord,
  TopicRecord,
  UserStatsRecord,
} from '@/types/arena';

export class ExamForgeArenaDatabase extends Dexie {
  documents!: EntityTable<DocumentRecord, 'id'>;
  topics!: EntityTable<TopicRecord, 'id'>;
  questions!: EntityTable<QuestionRecord, 'id'>;
  attempts!: EntityTable<AttemptRecord, 'id'>;
  mistakes!: EntityTable<MistakeRecord, 'id'>;
  studySessions!: EntityTable<StudySessionRecord, 'id'>;
  userStats!: EntityTable<UserStatsRecord, 'id'>;
  pdfBlobs!: EntityTable<PdfBlobRecord, 'id'>;

  constructor() {
    super('ExamForgeArenaDB');

    this.version(1).stores({
      documents: 'id, fileType, status, createdAt',
      topics: 'id, documentId, priorityTag, masteryScore, orderIndex',
      questions:
        'id, documentId, topicId, type, difficulty, isFeynmanCheck, updatedAt',
      attempts:
        'id, sessionId, questionId, topicId, mode, isCorrect, createdAt',
      mistakes:
        'id, &questionId, topicId, documentId, status, nextReviewAt, wrongCount',
      studySessions: 'id, mode, startedAt',
      userStats: 'id',
    });

    this.version(2).stores({
      documents: 'id, fileType, status, createdAt',
      topics: 'id, documentId, priorityTag, masteryScore, orderIndex',
      questions:
        'id, documentId, topicId, type, difficulty, isFeynmanCheck, updatedAt',
      attempts:
        'id, sessionId, questionId, topicId, mode, isCorrect, createdAt',
      mistakes:
        'id, &questionId, topicId, documentId, status, nextReviewAt, wrongCount',
      studySessions: 'id, mode, startedAt',
      userStats: 'id',
      pdfBlobs: 'id, &documentId, updatedAt',
    });
  }
}

export const db = new ExamForgeArenaDatabase();

export function isIndexedDbAvailable(): boolean {
  return typeof window !== 'undefined' && typeof indexedDB !== 'undefined';
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function ensureUserStats(): Promise<UserStatsRecord> {
  if (!isIndexedDbAvailable()) {
    return {
      id: 'singleton',
      totalXp: 0,
      spendableXp: 0,
      ownedPetIds: [],
      equippedPetId: null,
      petBonds: {},
      bestCombo: 0,
      bossesDefeated: 0,
      currentDailyStreak: 1,
      lastStudyDate: getTodayIsoDate(),
      pomodorosCompleted: 0,
      blitzHighScore: 0,
    };
  }
  const existing = await db.userStats.get('singleton');
  if (existing) {
    if (
      existing.spendableXp === undefined ||
      existing.ownedPetIds === undefined ||
      existing.equippedPetId === undefined ||
      existing.petBonds === undefined
    ) {
      const migrated: UserStatsRecord = {
        ...existing,
        spendableXp: existing.spendableXp ?? existing.totalXp,
        ownedPetIds: existing.ownedPetIds ?? [],
        equippedPetId: existing.equippedPetId ?? null,
        petBonds: existing.petBonds ?? {},
      };
      await db.userStats.put(migrated);
      return migrated;
    }
    return existing;
  }
  const initial: UserStatsRecord = {
    id: 'singleton',
    totalXp: 0,
    spendableXp: 0,
    ownedPetIds: [],
    equippedPetId: null,
    petBonds: {},
    bestCombo: 0,
    bossesDefeated: 0,
    currentDailyStreak: 1,
    lastStudyDate: getTodayIsoDate(),
    pomodorosCompleted: 0,
    blitzHighScore: 0,
    updatedAt: Date.now(),
  };
  await db.userStats.put(initial);
  return initial;
}

export async function incrementPomodoroCount(): Promise<{
  xpEarned: number;
  bonusXpFromPet: number;
  totalPetBonusPct: number;
  bondDelta: number;
  bondLeveledUpTo: string | null;
}> {
  if (!isIndexedDbAvailable()) {
    return {
      xpEarned: 0,
      bonusXpFromPet: 0,
      totalPetBonusPct: 0,
      bondDelta: 0,
      bondLeveledUpTo: null,
    };
  }
  await ensureUserStats();
  let outcome = {
    xpEarned: 50,
    bonusXpFromPet: 0,
    totalPetBonusPct: 0,
    bondDelta: 0,
    bondLeveledUpTo: null as string | null,
  };

  await db.transaction('rw', db.userStats, async () => {
    const stats = await db.userStats.get('singleton');
    if (!stats) return;
    const now = Date.now();
    const bonus = computePetAndCollectionBonus(stats, {
      activity: 'pomodoro',
    });
    const { finalXp, bonusXp } = bonus.apply(50);
    const bondRes = applyBondDeltaToStats(stats, 15, {
      incrementSession: true,
      now,
    });

    await db.userStats.update('singleton', {
      pomodorosCompleted: stats.pomodorosCompleted + 1,
      totalXp: stats.totalXp + finalXp,
      spendableXp: Math.max(0, (stats.spendableXp ?? stats.totalXp) + finalXp),
      petBonds: bondRes.nextPetBonds,
      lastStudyAt: now,
      updatedAt: now,
    });

    outcome = {
      xpEarned: finalXp,
      bonusXpFromPet: bonusXp,
      totalPetBonusPct: bonus.totalBonusPct,
      bondDelta: bondRes.bondDelta,
      bondLeveledUpTo: bondRes.nextTierLabel,
    };
  });

  return outcome;
}

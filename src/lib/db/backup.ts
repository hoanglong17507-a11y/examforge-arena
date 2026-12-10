import { z } from 'zod';
import { db, ensureUserStats } from '@/lib/db/dexie';
import type { ArenaBackupPayload } from '@/types/arena';

const optionIdSchema = z.enum(['A', 'B', 'C', 'D']);

const documentRecordSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  fileName: z.string().min(1),
  fileType: z.enum(['pdf', 'image', 'markdown', 'text', 'demo']),
  fileSizeBytes: z.number().nonnegative(),
  pageCount: z.number().int().positive(),
  status: z.enum(['processing', 'ready', 'error']),
  processedChunks: z.number().int().nonnegative(),
  totalChunks: z.number().int().positive(),
  summary: z.string(),
  createdAt: z.number(),
});

const topicRecordSchema = z.object({
  id: z.string().min(1),
  documentId: z.string().min(1),
  title: z.string().min(1),
  orderIndex: z.number().int().nonnegative(),
  priorityTag: z.enum(['core', 'high_yield', 'trap_heavy']),
  keyFormulasLatex: z.array(z.string()),
  summary: z.string(),
  masteryScore: z.number().min(0).max(100),
  totalAttempts: z.number().int().nonnegative(),
  avgResponseMs: z.number().nonnegative(),
});

const questionOptionSchema = z.object({
  id: optionIdSchema,
  contentLatex: z.string(),
  trapDiagnosis: z.string(),
});

const questionRecordSchema = z.object({
  id: z.string().min(1),
  documentId: z.string().min(1),
  topicId: z.string().min(1),
  type: z.enum([
    'single_choice',
    'multi_choice',
    'short_answer',
    'spot_the_error',
  ]),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  isFeynmanCheck: z.boolean(),
  trapCategory: z.string(),
  stemLatex: z.string().min(1),
  intuitionHintLatex: z.string(),
  options: z.array(questionOptionSchema),
  correctOptionIds: z.array(optionIdSchema),
  shortAnswerSpec: z
    .object({
      numericValue: z.number().optional(),
      tolerance: z.number().nonnegative().optional(),
      unit: z.string().optional(),
      acceptedTexts: z.array(z.string()),
    })
    .optional(),
  stepByStepSolutionLatex: z.string(),
  socraticPrompts: z.array(z.string()),
  parentQuestionId: z.string().optional(),
  updatedAt: z.number(),
});

const attemptRecordSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().min(1),
  questionId: z.string().min(1),
  topicId: z.string().min(1),
  mode: z.enum(['standard', 'sudden_death', 'boss', 'redemption']),
  submittedOptionIds: z.array(optionIdSchema).optional(),
  submittedText: z.string().optional(),
  isCorrect: z.boolean(),
  timeSpentMs: z.number().nonnegative(),
  comboAtAttempt: z.number().int().nonnegative(),
  powerUpsUsed: z.array(z.enum(['fifty_fifty', 'hint', 'freeze', 'double'])),
  pointsEarned: z.number(),
  createdAt: z.number(),
});

const mistakeRecordSchema = z.object({
  id: z.string().min(1),
  questionId: z.string().min(1),
  topicId: z.string().min(1),
  documentId: z.string().min(1),
  wrongCount: z.number().int().positive(),
  consecutiveCorrectToClear: z.number().int().nonnegative(),
  status: z.enum(['active', 'reviewing', 'cleared']),
  lastWrongOptionIds: z.array(optionIdSchema).optional(),
  lastWrongText: z.string().optional(),
  nextReviewAt: z.number(),
  lastMistakeAt: z.number(),
});

const studySessionRecordSchema = z.object({
  id: z.string().min(1),
  mode: z.enum(['standard', 'sudden_death', 'boss', 'redemption']),
  topicIds: z.array(z.string()),
  totalQuestions: z.number().int().nonnegative(),
  correctCount: z.number().int().nonnegative(),
  maxCombo: z.number().int().nonnegative(),
  score: z.number(),
  bossDefeated: z.boolean().optional(),
  durationMs: z.number().nonnegative(),
  startedAt: z.number(),
  completedAt: z.number().optional(),
});

const userStatsRecordSchema = z.object({
  id: z.literal('singleton'),
  totalXp: z.number().nonnegative(),
  bestCombo: z.number().int().nonnegative(),
  bossesDefeated: z.number().int().nonnegative(),
  currentDailyStreak: z.number().int().nonnegative(),
  lastStudyDate: z.string(),
  pomodorosCompleted: z.number().int().nonnegative(),
});

export const arenaBackupSchema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string(),
  documents: z.array(documentRecordSchema),
  topics: z.array(topicRecordSchema),
  questions: z.array(questionRecordSchema),
  attempts: z.array(attemptRecordSchema),
  mistakes: z.array(mistakeRecordSchema),
  studySessions: z.array(studySessionRecordSchema),
  userStats: z.array(userStatsRecordSchema),
});

export async function exportArenaDatabaseJson(): Promise<ArenaBackupPayload> {
  await ensureUserStats();
  const [
    documents,
    topics,
    questions,
    attempts,
    mistakes,
    studySessions,
    userStats,
  ] = await Promise.all([
    db.documents.toArray(),
    db.topics.toArray(),
    db.questions.toArray(),
    db.attempts.toArray(),
    db.mistakes.toArray(),
    db.studySessions.toArray(),
    db.userStats.toArray(),
  ]);

  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    documents,
    topics,
    questions,
    attempts,
    mistakes,
    studySessions,
    userStats,
  };
}

export async function downloadArenaBackupFile(): Promise<ArenaBackupPayload> {
  const payload = await exportArenaDatabaseJson();
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const stamp = payload.exportedAt.slice(0, 10);
  anchor.href = url;
  anchor.download = `examforge-arena-backup-${stamp}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  return payload;
}

export async function importArenaDatabaseJson(
  rawJson: string,
  strategy: 'replace' | 'merge' = 'replace'
): Promise<{
  documentsCount: number;
  topicsCount: number;
  questionsCount: number;
}> {
  let parsedUnknown: unknown;
  try {
    parsedUnknown = JSON.parse(rawJson);
  } catch {
    throw new Error('Tệp JSON không hợp lệ hoặc bị hỏng cú pháp.');
  }

  const parsed = arenaBackupSchema.safeParse(parsedUnknown);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new Error(
      `Dữ liệu sao lưu không đúng chuẩn Schema (${firstIssue?.path.join('.')}: ${firstIssue?.message}).`
    );
  }

  const data = parsed.data;

  await db.transaction(
    'rw',
    [
      db.documents,
      db.topics,
      db.questions,
      db.attempts,
      db.mistakes,
      db.studySessions,
      db.userStats,
    ],
    async () => {
      if (strategy === 'replace') {
        await Promise.all([
          db.documents.clear(),
          db.topics.clear(),
          db.questions.clear(),
          db.attempts.clear(),
          db.mistakes.clear(),
          db.studySessions.clear(),
          db.userStats.clear(),
        ]);
      }

      if (data.documents.length > 0) await db.documents.bulkPut(data.documents);
      if (data.topics.length > 0) await db.topics.bulkPut(data.topics);
      if (data.questions.length > 0) await db.questions.bulkPut(data.questions);
      if (data.attempts.length > 0) await db.attempts.bulkPut(data.attempts);
      if (data.mistakes.length > 0) await db.mistakes.bulkPut(data.mistakes);
      if (data.studySessions.length > 0)
        await db.studySessions.bulkPut(data.studySessions);
      if (data.userStats.length > 0) await db.userStats.bulkPut(data.userStats);
    }
  );

  await ensureUserStats();

  return {
    documentsCount: data.documents.length,
    topicsCount: data.topics.length,
    questionsCount: data.questions.length,
  };
}

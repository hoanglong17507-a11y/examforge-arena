import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { evaluateAnswer } from '@/lib/math/answerEvaluator';
import {
  calculateAttemptPoints,
  calculateExamReadiness,
  computeNextDailyStreak,
} from '@/lib/engine/masteryCalculator';
import {
  compareDocumentGroupsForPicker,
  interleaveBossQuestions,
  interleaveQuestionsByType,
  makeUnassignedTopicId,
  matchesSelectedTopic,
  selectQuickBlitzQuestions,
} from '@/lib/engine/deckBuilder';
import {
  hasLikelyUnbalancedLatex,
  sanitizeLatexInJson,
} from '@/lib/math/latexSanitizer';
import {
  buildSrsRescueQueue,
  getDaysUntilExam,
  getMascotEvolution,
  isMascotSleepy,
  MASCOT_SLEEP_THRESHOLD_MS,
} from '@/lib/engine/srsEngine';
import { arenaBackupSchema } from '@/lib/db/backup';
import {
  buildGenerationOrderPrompt,
} from '@/lib/ai/generationOrder';
import {
  CONCEPT_STAGE_ORDER,
  deriveConceptTakeaway,
  inferConceptStage,
  selectBlitzChapterArc,
  selectStandardChapterArcs,
} from '@/lib/engine/conceptArcEngine';
import { DEMO_QUESTIONS } from '@/lib/db/demoSeed';
import { uint8ArrayToBase64 } from '@/lib/ai/pdfChunker';
import {
  getNextUnownedPetGoal,
  getPetById,
  PET_CATALOG,
  PET_TIER_PRICE,
} from '@/data/pets';
import {
  calculateBalancedXpGain,
  formatCompactXp,
  getEffectiveSpendableXp,
} from '@/lib/engine/petEconomy';
import { classifyQuotaStatus } from '@/lib/ai/providerAdapter';
import { getIncompleteDocumentInfo } from '@/lib/ai/ingestionPipeline';
import {
  parsePrebuiltQuestionsInput,
  SAMPLE_PREBUILT_JSON,
} from '@/lib/import/prebuiltQuestionParser';
import {
  ALL_COURSES_ID,
  filterScopeByCourse,
  mergeCourseLists,
  mergeFlashcardReviews,
  resolveEffectiveExamDate,
  UNASSIGNED_COURSE_ID,
} from '@/lib/engine/courseManager';
import {
  buildAutoFlashcards,
  computeNextFlashcardReview,
} from '@/lib/engine/flashcardEngine';
import {
  calculateVietnameseGpaGrade,
  gradeMockExamSubmission,
} from '@/lib/engine/mockExamEngine';
import type {
  AttemptRecord,
  CourseRecord,
  MistakeRecord,
  QuestionRecord,
  TopicRecord,
} from '@/types/arena';

function makeQuestion(
  overrides: Partial<QuestionRecord> = {}
): QuestionRecord {
  return {
    id: overrides.id ?? 'q-1',
    documentId: overrides.documentId ?? 'doc-1',
    topicId: overrides.topicId ?? 'topic-1',
    type: overrides.type ?? 'single_choice',
    difficulty: overrides.difficulty ?? 2,
    isFeynmanCheck: overrides.isFeynmanCheck ?? false,
    trapCategory: overrides.trapCategory ?? 'Dấu',
    stemLatex: overrides.stemLatex ?? 'Tính $1+1$',
    intuitionHintLatex: overrides.intuitionHintLatex ?? 'Gợi ý',
    options: overrides.options ?? [
      { id: 'A', contentLatex: '1', trapDiagnosis: 'Sai' },
      { id: 'B', contentLatex: '2', trapDiagnosis: 'Đúng' },
      { id: 'C', contentLatex: '3', trapDiagnosis: 'Sai' },
      { id: 'D', contentLatex: '4', trapDiagnosis: 'Sai' },
    ],
    correctOptionIds: overrides.correctOptionIds ?? ['B'],
    shortAnswerSpec: overrides.shortAnswerSpec,
    stepByStepSolutionLatex: overrides.stepByStepSolutionLatex ?? '$1+1=2$',
    socraticPrompts: overrides.socraticPrompts ?? ['Tại sao?'],
    conceptStage: overrides.conceptStage,
    conceptTakeawayLatex: overrides.conceptTakeawayLatex,
    updatedAt: overrides.updatedAt ?? 1000,
  };
}

test('evaluateAnswer supports pi fractions, plain numbers, units, and multi_choice', () => {
  const piHalfQ = makeQuestion({
    type: 'short_answer',
    options: [],
    correctOptionIds: [],
    shortAnswerSpec: {
      numericValue: Math.PI / 2,
      tolerance: 0.01,
      unit: 'rad',
      acceptedTexts: ['pi/2'],
    },
  });

  assert.equal(evaluateAnswer(piHalfQ, { shortAnswerText: 'pi/2' }).isCorrect, true);
  assert.equal(evaluateAnswer(piHalfQ, { shortAnswerText: 'π/2' }).isCorrect, true);
  assert.equal(
    evaluateAnswer(piHalfQ, { shortAnswerText: '0.5π rad' }).isCorrect,
    true
  );

  const sqrtHalfQ = makeQuestion({
    type: 'short_answer',
    options: [],
    correctOptionIds: [],
    shortAnswerSpec: {
      numericValue: Math.SQRT2 / 2,
      tolerance: 0.01,
      acceptedTexts: [],
    },
  });
  assert.equal(
    evaluateAnswer(sqrtHalfQ, { shortAnswerText: '√2/2' }).isCorrect,
    true
  );
  assert.equal(
    evaluateAnswer(sqrtHalfQ, { shortAnswerText: 'sqrt(2)/2' }).isCorrect,
    true
  );

  const twoSqrtThreeQ = makeQuestion({
    type: 'short_answer',
    options: [],
    correctOptionIds: [],
    shortAnswerSpec: {
      numericValue: 2 * Math.sqrt(3),
      tolerance: 0.01,
      acceptedTexts: [],
    },
  });
  assert.equal(
    evaluateAnswer(twoSqrtThreeQ, { shortAnswerText: '2√3' }).isCorrect,
    true
  );
  assert.equal(
    evaluateAnswer(twoSqrtThreeQ, { shortAnswerText: '2*sqrt(3)' }).isCorrect,
    true
  );
  assert.equal(
    evaluateAnswer(piHalfQ, { shortAnswerText: '0.5pi rad' }).isCorrect,
    true
  );
  assert.equal(
    evaluateAnswer(piHalfQ, { shortAnswerText: '1.57 rad' }).isCorrect,
    true
  );
  assert.equal(
    evaluateAnswer(piHalfQ, { shortAnswerText: '3pi/4' }).isCorrect,
    false
  );

  const threeQuarterPiQ = makeQuestion({
    type: 'short_answer',
    options: [],
    correctOptionIds: [],
    shortAnswerSpec: {
      numericValue: (3 * Math.PI) / 4,
      tolerance: 0.01,
      acceptedTexts: [],
    },
  });
  assert.equal(
    evaluateAnswer(threeQuarterPiQ, { shortAnswerText: '3pi/4' }).isCorrect,
    true
  );
  assert.equal(
    evaluateAnswer(threeQuarterPiQ, { shortAnswerText: '3*pi/4' }).isCorrect,
    true
  );

  const multiQ = makeQuestion({
    type: 'multi_choice',
    correctOptionIds: ['A', 'C'],
  });
  assert.equal(
    evaluateAnswer(multiQ, { selectedOptionIds: ['C', 'A'] }).isCorrect,
    true
  );
  assert.equal(
    evaluateAnswer(multiQ, { selectedOptionIds: ['A'] }).isCorrect,
    false
  );
});

test('computeNextDailyStreak resets after missed day and increments only on yesterday', () => {
  assert.equal(computeNextDailyStreak('2026-12-12', 4, '2026-12-12'), 4);
  assert.equal(computeNextDailyStreak('2026-12-12', 0, '2026-12-12'), 1);
  assert.equal(computeNextDailyStreak('2026-12-11', 4, '2026-12-12'), 5);
  assert.equal(computeNextDailyStreak('2026-12-09', 4, '2026-12-12'), 1);
  assert.equal(computeNextDailyStreak('2026-11-30', 6, '2026-12-01'), 7);
});

test('calculateAttemptPoints & calculateExamReadiness compute combo and penalties accurately', () => {
  const pts = calculateAttemptPoints({
    isCorrect: true,
    difficulty: 3,
    comboAfterAnswer: 5,
    timeSpentMs: 4000,
    usedDoubleJeopardy: true,
  });
  // (150 + 40) * 3 * 2 = 1140
  assert.equal(pts, 1140);

  const penalty = calculateAttemptPoints({
    isCorrect: false,
    difficulty: 2,
    comboAfterAnswer: 0,
    timeSpentMs: 10000,
    usedDoubleJeopardy: true,
  });
  assert.equal(penalty, -60);

  const topics: TopicRecord[] = [
    {
      id: 't1',
      documentId: 'd1',
      title: 'T1',
      orderIndex: 0,
      priorityTag: 'core',
      keyFormulasLatex: [],
      summary: '',
      masteryScore: 80,
      totalAttempts: 5,
      avgResponseMs: 6000,
    },
    {
      id: 't2',
      documentId: 'd1',
      title: 'T2',
      orderIndex: 1,
      priorityTag: 'core',
      keyFormulasLatex: [],
      summary: '',
      masteryScore: 60,
      totalAttempts: 3,
      avgResponseMs: 9000,
    },
  ];
  assert.equal(calculateExamReadiness(topics, 0), 75);
});

test('deckBuilder handles empty validTopicIds, unassigned buckets, and round-robin interleaving', () => {
  const qAssigned = makeQuestion({
    id: 'q1',
    documentId: 'doc-multi',
    topicId: 'topic-a',
  });
  const qUnassigned = makeQuestion({
    id: 'q2',
    documentId: 'doc-legacy',
    topicId: '',
  });

  // Never auto-select when selection is empty
  assert.equal(matchesSelectedTopic(qAssigned, [], new Set(['topic-a'])), false);

  // Even if validTopicIds is still empty, direct topicId match MUST succeed
  assert.equal(matchesSelectedTopic(qAssigned, ['topic-a'], new Set()), true);

  // Unassigned legacy question matches __doc_unassigned__:doc-legacy
  assert.equal(
    matchesSelectedTopic(
      qUnassigned,
      [makeUnassignedTopicId('doc-legacy')],
      new Set(['topic-a'])
    ),
    true
  );

  const mixed = interleaveQuestionsByType([
    makeQuestion({ id: 's1', type: 'single_choice' }),
    makeQuestion({ id: 's2', type: 'single_choice' }),
    makeQuestion({ id: 'm1', type: 'multi_choice' }),
    makeQuestion({ id: 'a1', type: 'short_answer' }),
    makeQuestion({ id: 'e1', type: 'spot_the_error' }),
  ]);
  assert.deepEqual(
    mixed.slice(0, 4).map((q) => q.type),
    ['single_choice', 'multi_choice', 'short_answer', 'spot_the_error']
  );

  const bossOrdered = interleaveBossQuestions([
    makeQuestion({ id: 'b1', type: 'single_choice', difficulty: 1 }),
    makeQuestion({ id: 'b3', type: 'single_choice', difficulty: 3 }),
    makeQuestion({ id: 'b2', type: 'single_choice', difficulty: 2 }),
  ]);
  assert.deepEqual(
    bossOrdered.map((q) => q.difficulty),
    [3, 2, 1]
  );
});

test('latexSanitizer recovers JSON-eaten backslashes and detects unbalanced braces', () => {
  const corrupted = '\u000crac{1}{2} + \theta + \u0008eta + \\left(\\frac{1}{2}\right)';
  const fixed = sanitizeLatexInJson(corrupted);
  assert.match(fixed, /\\frac\{1\}\{2\}/);
  assert.match(fixed, /\\theta/);
  assert.match(fixed, /\\beta/);
  assert.match(fixed, /\\right\)/);

  assert.equal(hasLikelyUnbalancedLatex('$$\\frac{1}{2$$'), true);
  assert.equal(hasLikelyUnbalancedLatex('$$\\frac{1}{2}$$'), false);
});

test('buildSrsRescueQueue prioritizes overdue mistakes and slow recalls', () => {
  const now = Date.now();
  const qFast = makeQuestion({ id: 'q-fast', difficulty: 1 });
  const qSlow = makeQuestion({ id: 'q-slow', difficulty: 2 });
  const qWrong = makeQuestion({ id: 'q-wrong', difficulty: 3 });

  const attempts: AttemptRecord[] = [
    {
      id: 'a1',
      sessionId: 's1',
      questionId: 'q-fast',
      topicId: 'topic-1',
      mode: 'standard',
      isCorrect: true,
      timeSpentMs: 4000,
      comboAtAttempt: 1,
      powerUpsUsed: [],
      pointsEarned: 100,
      createdAt: now - 5000,
    },
    {
      id: 'a2',
      sessionId: 's1',
      questionId: 'q-slow',
      topicId: 'topic-1',
      mode: 'standard',
      isCorrect: true,
      timeSpentMs: 25000,
      comboAtAttempt: 2,
      powerUpsUsed: [],
      pointsEarned: 150,
      createdAt: now - 4000,
    },
  ];
  const mistakes: MistakeRecord[] = [
    {
      id: 'm1',
      questionId: 'q-wrong',
      topicId: 'topic-1',
      documentId: 'doc-1',
      wrongCount: 2,
      consecutiveCorrectToClear: 0,
      status: 'active',
      nextReviewAt: now - 1000,
      lastMistakeAt: now - 60000,
    },
  ];

  const queue = buildSrsRescueQueue([qFast, qSlow, qWrong], attempts, mistakes, []);
  assert.deepEqual(
    queue.map((item) => item.question.id),
    ['q-wrong', 'q-slow', 'q-fast']
  );
  assert.equal(getDaysUntilExam('invalid-date'), null);
});

test('StudyMascot evolution tiers and 48h sleepiness check behave accurately', () => {
  assert.equal(getMascotEvolution(0).tier, 1);
  assert.equal(getMascotEvolution(24).name, 'Tân Binh Ngơ Ngác');
  assert.equal(getMascotEvolution(25).tier, 2);
  assert.equal(getMascotEvolution(54).name, 'Thợ Săn Bẫy');
  assert.equal(getMascotEvolution(55).tier, 3);
  assert.equal(getMascotEvolution(84).name, 'Pháp Sư Qua Môn');
  assert.equal(getMascotEvolution(85).tier, 4);
  assert.equal(getMascotEvolution(100).name, 'Trùm Cuối A+');

  const now = 1_765_000_000_000;
  assert.equal(isMascotSleepy(undefined, now), false);
  assert.equal(isMascotSleepy(now - 1000 * 60 * 60 * 12, now), false);
  assert.equal(isMascotSleepy(now - MASCOT_SLEEP_THRESHOLD_MS, now), false);
  assert.equal(isMascotSleepy(now - MASCOT_SLEEP_THRESHOLD_MS - 1, now), true);
});

test('arenaBackupSchema validates Quick Blitz sessions and blitzHighScore', () => {
  const parsed = arenaBackupSchema.safeParse({
    schemaVersion: 1,
    exportedAt: '2026-12-15T00:00:00Z',
    documents: [],
    topics: [],
    questions: [],
    attempts: [],
    mistakes: [],
    studySessions: [
      {
        id: 'sess-blitz-1',
        mode: 'blitz',
        topicIds: [],
        totalQuestions: 10,
        correctCount: 8,
        maxCombo: 5,
        score: 1450,
        durationMs: 60000,
        startedAt: 1000,
        completedAt: 61000,
      },
    ],
    userStats: [
      {
        id: 'singleton',
        totalXp: 1500,
        bestCombo: 5,
        bossesDefeated: 0,
        currentDailyStreak: 1,
        lastStudyDate: '2026-12-15',
        pomodorosCompleted: 1,
        blitzHighScore: 1450,
        lastStudyAt: 61000,
      },
    ],
  });
  assert.equal(parsed.success, true);
});

test('parsePrebuiltQuestionsInput parses JSON sample, Markdown, unbalanced-escape LaTeX, and rejects invalid cleanly', () => {
  // 1. Sample JSON
  const sampleRes = parsePrebuiltQuestionsInput(SAMPLE_PREBUILT_JSON);
  assert.equal(sampleRes.format, 'json');
  assert.equal(sampleRes.validItems.length, 3);
  assert.equal(sampleRes.errors.length, 0);
  assert.equal(sampleRes.detectedTopics.length, 2);

  // 2. Fenced JSON mixing properly escaped \\alpha with unescaped \frac and \sqrt
  const fencedRaw = [
    '```json',
    '[{"stemLatex":"Tính \\frac{1}{2} + \\\\alpha + \\sqrt{x}","options":["1","2","3","4"],"correctOptionIds":["A"],"stepByStepSolutionLatex":"Xem \\theta"}]',
    '```',
  ].join('\n');
  const fencedRes = parsePrebuiltQuestionsInput(fencedRaw);
  assert.equal(fencedRes.validItems.length, 1);
  assert.equal(fencedRes.errors.length, 0);
  assert.equal(fencedRes.validItems[0].stemLatex.includes('\\frac'), true);
  assert.equal(fencedRes.validItems[0].stemLatex.includes('\\alpha'), true);
  assert.equal(fencedRes.validItems[0].stemLatex.includes('\\\\alpha'), false);
  assert.equal(fencedRes.validItems[0].stemLatex.includes('\\sqrt{x}'), true);
  assert.equal(fencedRes.validItems[0].stepByStepSolutionLatex.includes('\\theta'), true);

  // 3. Structured Markdown
  const mdInput = [
    '# Đề Ôn Tập Động Lực Học',
    '## Chương 1: Định luật Newton',
    '### Câu 1: Lực tổng hợp lên vật khối lượng $m=2\\,\\text{kg}$ đang đứng yên có gia tốc $a=3\\,\\text{m/s}^2$ là?',
    'A. $3\\,\\text{N}$',
    'B. $6\\,\\text{N}$',
    'C. $1.5\\,\\text{N}$',
    'D. $0\\,\\text{N}$',
    'Đáp án: B',
    'Giải thích: $F = ma = 6\\,\\text{N}$',
    '### Câu 2: Chọn các phát biểu đúng về quán tính:',
    'A. Phụ thuộc khối lượng',
    'B. Không phụ thuộc vận tốc tức thời',
    'C. Phụ thuộc nhiệt độ',
    'D. Luôn bằng 0',
    'Đáp án: A, B',
  ].join('\n');
  const mdRes = parsePrebuiltQuestionsInput(mdInput);
  assert.equal(mdRes.format, 'markdown');
  assert.equal(mdRes.detectedTitle, 'Đề Ôn Tập Động Lực Học');
  assert.equal(mdRes.validItems.length, 2);
  assert.equal(mdRes.validItems[0].type, 'single_choice');
  assert.equal(mdRes.validItems[1].type, 'multi_choice');

  // 4. Malformed JSON does not throw
  const badRes = parsePrebuiltQuestionsInput('{ "questions": [ invalid json ');
  assert.equal(badRes.validItems.length, 0);
  assert.equal(badRes.errors.length > 0, true);
});

test('buildGenerationOrderPrompt prioritizes custom order over difficulty preset', () => {
  const defaultM3 = buildGenerationOrderPrompt(3, '   ');
  assert.equal(defaultM3.includes('Mức 3'), true);
  assert.equal(defaultM3.includes('ƯU TIÊN CAO NHẤT'), false);

  const withCustom = buildGenerationOrderPrompt(
    1,
    'Ưu tiên câu tìm bước giải sai chương Laplace'
  );
  assert.equal(withCustom.startsWith('ƯU TIÊN CAO NHẤT'), true);
  assert.equal(withCustom.includes('Laplace'), true);
  assert.equal(withCustom.includes('Mức 1'), true);
});

test('Markdown text short_answer avoids Number("") === 0 bug and uint8ArrayToBase64 encodes cleanly', () => {
  const mdTextShort = [
    '## Chương 1: Mạch xoay chiều',
    '### Câu 1: Khi $Z_L > Z_C$, mạch RLC nối tiếp có tính gì?',
    'Đáp án: Cảm kháng',
    'Giải thích: $Z_L > Z_C$ nên điện áp sớm pha hơn dòng điện.',
  ].join('\n');

  const res = parsePrebuiltQuestionsInput(mdTextShort);
  assert.equal(res.validItems.length, 1);
  assert.equal(res.validItems[0].type, 'short_answer');
  assert.equal(res.validItems[0].numericValue, null);
  assert.deepEqual(res.validItems[0].acceptedTexts, ['Cảm kháng']);

  const bytes = new TextEncoder().encode('ExamForge Arena SI 2026');
  const encoded = uint8ArrayToBase64(bytes);
  assert.equal(
    Buffer.from(encoded, 'base64').toString('utf8'),
    'ExamForge Arena SI 2026'
  );
});

test('PET_CATALOG & petEconomy enforce 4 rarity tiers, anti-farm dampening, and safe spendableXp migration', () => {
  assert.equal(PET_CATALOG.length, 23);
  const rarities = new Set(PET_CATALOG.map((p) => p.rarity));
  assert.deepEqual(
    Array.from(rarities).sort(),
    ['common', 'epic', 'legendary', 'rare']
  );
  assert.ok(PET_CATALOG.every((p) => p.image.startsWith('/pets/') && p.image.endsWith('.webp')));
  assert.ok(
    PET_CATALOG.every((p) => p.price === PET_TIER_PRICE[p.rarity])
  );
  assert.equal(getPetById('09-celestial-dragon')?.price, 50000);
  assert.equal(getPetById('23-inferno-lava-dragon')?.price, 50000);
  assert.equal(getPetById('19-royal-amethyst-dragon')?.price, 25000);
  assert.equal(getPetById('16-tribal-dragon')?.price, 9000);
  assert.equal(getPetById('11-flame-dragon')?.price, 2500);

  // Legacy userStats without spendableXp safely migrates from totalXp
  assert.equal(getEffectiveSpendableXp({ totalXp: 1450 }), 1450);
  assert.equal(
    getEffectiveSpendableXp({ totalXp: 1450, spendableXp: 950 }),
    950
  );

  // Balanced XP economy: Boss x2.5, SRS/Redemption x2, repeat farm dampened
  assert.equal(
    calculateBalancedXpGain({
      rawPoints: 100,
      mode: 'boss',
      isMistakeOrSrs: false,
      recentCorrectCountForQuestion: 2,
      topicMasteryScore: 90,
    }).xpEarned,
    250
  );
  assert.equal(
    calculateBalancedXpGain({
      rawPoints: 100,
      mode: 'redemption',
      isMistakeOrSrs: true,
      recentCorrectCountForQuestion: 1,
      topicMasteryScore: 60,
    }).xpEarned,
    200
  );
  assert.equal(
    calculateBalancedXpGain({
      rawPoints: 100,
      mode: 'standard',
      isMistakeOrSrs: false,
      recentCorrectCountForQuestion: 2,
      topicMasteryScore: 70,
    }).xpEarned,
    50
  );
  assert.equal(
    calculateBalancedXpGain({
      rawPoints: 100,
      mode: 'standard',
      isMistakeOrSrs: false,
      recentCorrectCountForQuestion: 3,
      topicMasteryScore: 95,
    }).xpEarned,
    20
  );

  // Next unowned pet goal
  const goal = getNextUnownedPetGoal(['01-capybara'], 350);
  assert.equal(goal?.nextPet.id, '02-tabby-cat');
  assert.equal(goal?.missingXp, 2150);
  assert.equal(
    getNextUnownedPetGoal(PET_CATALOG.map((p) => p.id), 5000),
    null
  );
});

test('courseManager scopes documents, topics, questions and exam dates per course cleanly', () => {
  const courses: CourseRecord[] = [
    {
      id: 'c-phys',
      name: 'Vật lý 1',
      color: '#2563EB',
      examDate: '2026-12-28',
      createdAt: 100,
      updatedAt: 100,
    },
    {
      id: 'c-calc',
      name: 'Giải tích 2',
      color: '#10B981',
      examDate: '2026-12-22',
      createdAt: 200,
      updatedAt: 200,
    },
  ];
  const docs = [
    { id: 'd1', courseId: 'c-phys' },
    { id: 'd2', courseId: 'c-calc' },
    { id: 'd3' }, // legacy unassigned
  ];
  const topics = [
    { id: 't1', documentId: 'd1' },
    { id: 't2', documentId: 'd2' },
    { id: 't3', documentId: 'd3' },
  ];
  const qs = [
    { id: 'q1', documentId: 'd1', topicId: 't1' },
    { id: 'q2', documentId: 'd2', topicId: 't2' },
    { id: 'q3', documentId: 'd3', topicId: 't3' },
  ];

  const scopedPhys = filterScopeByCourse({
    activeCourseId: 'c-phys',
    courses,
    documents: docs,
    topics,
    questions: qs,
    mistakes: [],
  });
  assert.deepEqual(
    scopedPhys.documents.map((d) => d.id),
    ['d1']
  );
  assert.deepEqual(
    scopedPhys.questions.map((q) => q.id),
    ['q1']
  );
  assert.equal(scopedPhys.unassignedCount, 1);

  const scopedUnassigned = filterScopeByCourse({
    activeCourseId: UNASSIGNED_COURSE_ID,
    courses,
    documents: docs,
    topics,
    questions: qs,
    mistakes: [],
  });
  assert.deepEqual(
    scopedUnassigned.documents.map((d) => d.id),
    ['d3']
  );

  // Exam date resolution picks course date, or nearest upcoming when viewing All
  assert.equal(
    resolveEffectiveExamDate('c-phys', courses, '2026-12-30', '2026-12-20'),
    '2026-12-28'
  );
  assert.equal(
    resolveEffectiveExamDate(ALL_COURSES_ID, courses, '2026-12-30', '2026-12-20'),
    '2026-12-22'
  );

  // Per-item JSONB merge keeps latest updatedAt
  const merged = mergeCourseLists(courses, [
    {
      ...courses[0],
      name: 'Vật lý Đại cương 1',
      updatedAt: 500,
    },
  ]);
  assert.equal(merged.find((c) => c.id === 'c-phys')?.name, 'Vật lý Đại cương 1');

  const mergedReviews = mergeFlashcardReviews(
    {
      'fc-1': {
        cardId: 'fc-1',
        rating: 'fuzzy',
        intervalDays: 1,
        reps: 1,
        nextReviewAt: 1000,
        lastReviewedAt: 100,
      },
    },
    {
      'fc-1': {
        cardId: 'fc-1',
        rating: 'known',
        intervalDays: 3,
        reps: 2,
        nextReviewAt: 2000,
        lastReviewedAt: 500,
      },
    }
  );
  assert.equal(mergedReviews['fc-1'].rating, 'known');
});

test('flashcardEngine generates 0-token cards and enforces SRS intervals + daily XP cap', () => {
  const topic: TopicRecord = {
    id: 'topic-rlc',
    documentId: 'doc-1',
    title: 'Mạch RLC',
    orderIndex: 0,
    priorityTag: 'high_yield',
    keyFormulasLatex: ['Z = \\sqrt{R^2 + (Z_L - Z_C)^2}'],
    summary: 'Tổng trở mạch RLC nối tiếp',
    masteryScore: 0,
    totalAttempts: 0,
    avgResponseMs: 0,
  };
  const cards = buildAutoFlashcards([topic], [makeQuestion({ topicId: 'topic-rlc' })]);
  // 1 summary card + 1 formula card + 1 question card
  assert.equal(cards.length, 3);
  assert.match(cards[1].frontLatex, /Z = \\text\{\?\}/);

  const now = 1_765_000_000_000;
  const firstKnown = computeNextFlashcardReview(
    undefined,
    'known',
    'fc-1',
    now,
    '2026-12-17'
  );
  assert.equal(firstKnown.nextState.intervalDays, 3);
  assert.equal(firstKnown.xpAwarded, 8);

  // Same-day repeat grants 0 XP (anti-farm)
  const repeatSameDay = computeNextFlashcardReview(
    firstKnown.nextState,
    'known',
    'fc-1',
    now + 60_000,
    '2026-12-17'
  );
  assert.equal(repeatSameDay.nextState.intervalDays, 6);
  assert.equal(repeatSameDay.xpAwarded, 0);

  // Next calendar day grants XP again
  const nextDay = computeNextFlashcardReview(
    repeatSameDay.nextState,
    'fuzzy',
    'fc-1',
    now + 86_400_000,
    '2026-12-18'
  );
  assert.equal(nextDay.nextState.intervalDays, 1);
  assert.equal(nextDay.xpAwarded, 4);
});

test('mockExamEngine grades all formats accurately and converts score/10 to GPA letter grades', () => {
  assert.equal(calculateVietnameseGpaGrade(9.5).letter, 'A+');
  assert.equal(calculateVietnameseGpaGrade(8.5).letter, 'A');
  assert.equal(calculateVietnameseGpaGrade(8.0).isHonors, true);
  assert.equal(calculateVietnameseGpaGrade(7.5).letter, 'B');
  assert.equal(calculateVietnameseGpaGrade(7.5).isHonors, false);
  assert.equal(calculateVietnameseGpaGrade(3.5).letter, 'F');

  const q1 = makeQuestion({ id: 'mq1', type: 'single_choice', correctOptionIds: ['B'] });
  const q2 = makeQuestion({
    id: 'mq2',
    type: 'short_answer',
    options: [],
    correctOptionIds: [],
    shortAnswerSpec: { numericValue: 220, tolerance: 0.5, unit: 'V', acceptedTexts: ['220'] },
  });
  const q3 = makeQuestion({
    id: 'mq3',
    type: 'multi_choice',
    correctOptionIds: ['A', 'C'],
  });
  const q4 = makeQuestion({ id: 'mq4', type: 'spot_the_error', correctOptionIds: ['D'] });

  const report = gradeMockExamSubmission([q1, q2, q3, q4], {
    mq1: { selectedOptionIds: ['B'], shortAnswerText: '' },
    mq2: { selectedOptionIds: [], shortAnswerText: '220' },
    mq3: { selectedOptionIds: ['A'], shortAnswerText: '' }, // wrong (incomplete multi)
    // mq4 left unanswered
  });

  assert.equal(report.totalQuestions, 4);
  assert.equal(report.correctCount, 2);
  assert.equal(report.unansweredCount, 1);
  assert.equal(report.wrongCount, 2);
  assert.equal(report.scoreOutOf10, 5);
  assert.equal(report.gpa.letter, 'D+');

  // Verify mock_exam + new fields pass arenaBackupSchema
  const backupValid = arenaBackupSchema.safeParse({
    schemaVersion: 1,
    exportedAt: '2026-12-17T00:00:00Z',
    documents: [],
    topics: [],
    questions: [],
    attempts: [],
    mistakes: [],
    studySessions: [
      {
        id: 'sess-mock-1',
        mode: 'mock_exam',
        topicIds: ['topic-1'],
        totalQuestions: 4,
        correctCount: 2,
        maxCombo: 2,
        score: 200,
        scoreOutOf10: 5,
        letterGrade: 'D+',
        durationMs: 60000,
        startedAt: 1700000000000,
      },
    ],
    userStats: [],
  });
  assert.equal(backupValid.success, true);
});

test('selectQuickBlitzQuestions keeps short conceptual/formula single_choice and falls back safely', () => {
  const shortConcept1 = makeQuestion({ id: 'qc-1', difficulty: 1, stemLatex: 'Đơn vị của từ thông là gì?' });
  const shortConcept2 = makeQuestion({ id: 'qc-2', difficulty: 1, stemLatex: 'Định luật Ohm cho toàn mạch?' });
  const shortFeynman = makeQuestion({ id: 'qc-3', difficulty: 3, isFeynmanCheck: true, stemLatex: 'Nếu tăng gấp đôi $R$ thì dòng điện thay đổi thế nào?' });
  const shortFormula = makeQuestion({ id: 'qc-4', difficulty: 2, stemLatex: 'Công thức biến đổi tổng trở $Z$ của mạch RLC?' });
  const shortUnit = makeQuestion({ id: 'qc-5', difficulty: 2, stemLatex: 'Quan hệ giữa $U_0$ và giá trị hiệu dụng $U$?' });

  // Should be excluded from Tier 1
  const spotErr = makeQuestion({ id: 'ex-spot', type: 'spot_the_error', difficulty: 1 });
  const multiQ = makeQuestion({ id: 'ex-multi', type: 'multi_choice', difficulty: 1 });
  const shortAns = makeQuestion({ id: 'ex-sa', type: 'short_answer', difficulty: 1, options: [] });
  const tableQ = makeQuestion({ id: 'ex-table', difficulty: 1, stemLatex: '| A | B |\n|---|---|\n| 1 | 2 |' });
  const matrixQ = makeQuestion({ id: 'ex-mat', difficulty: 1, stemLatex: '$$\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}$$' });
  const hardTrap = makeQuestion({ id: 'ex-hard', difficulty: 3, isFeynmanCheck: false, stemLatex: 'Bẫy tính nhanh?' });
  const heavyNumPlug = makeQuestion({
    id: 'ex-num',
    difficulty: 2,
    stemLatex: 'Cho $R=120\\,\\Omega$, $L=350\\,\\text{mH}$, $C=45\\,\\mu\\text{F}$, $U=220\\,\\text{V}$. Tính $I$?',
  });

  const pickedStrict = selectQuickBlitzQuestions([
    shortConcept1,
    shortConcept2,
    shortFeynman,
    shortFormula,
    shortUnit,
    spotErr,
    multiQ,
    shortAns,
    tableQ,
    matrixQ,
    hardTrap,
    heavyNumPlug,
  ]);
  assert.equal(pickedStrict.length, 5);
  assert.deepEqual(
    new Set(pickedStrict.map((q) => q.id)),
    new Set(['qc-1', 'qc-2', 'qc-3', 'qc-4', 'qc-5'])
  );

  // When fewer than 5 Tier 1 questions exist, Tier 2 short difficulty <= 2 single_choice backfills safely
  const fallbackPool = selectQuickBlitzQuestions([
    shortConcept1,
    heavyNumPlug,
    spotErr,
    hardTrap,
  ]);
  assert.equal(fallbackPool.length, 2);
  assert.equal(fallbackPool[0].id, 'qc-1');
  assert.equal(fallbackPool[1].id, 'ex-num');
});

test('formatCompactXp formats XP cleanly for compact mobile headers', () => {
  assert.equal(formatCompactXp(-50), '0');
  assert.equal(formatCompactXp(0), '0');
  assert.equal(formatCompactXp(850), '850');
  assert.equal(formatCompactXp(9950), '9.950');
  assert.equal(formatCompactXp(10000), '10k');
  assert.equal(formatCompactXp(12500), '12,5k');
  assert.equal(formatCompactXp(20000), '20k');
  assert.equal(formatCompactXp(105400), '105k');
});

test('classifyQuotaStatus identifies quota/auth errors and ignores non-quota statuses', () => {
  assert.equal(classifyQuotaStatus(429), 429);
  assert.equal(classifyQuotaStatus('RESOURCE_EXHAUSTED: quota exceeded'), 429);
  assert.equal(classifyQuotaStatus(402), 402);
  assert.equal(classifyQuotaStatus('insufficient_quota / billing'), 402);
  assert.equal(classifyQuotaStatus(401), 401);
  assert.equal(classifyQuotaStatus('API key not valid. Please pass a valid key'), 401);
  assert.equal(classifyQuotaStatus(403), 403);
  assert.equal(classifyQuotaStatus('PERMISSION_DENIED'), 403);
  assert.equal(classifyQuotaStatus(404), null);
  assert.equal(classifyQuotaStatus('HTTP 500 Internal Server Error'), null);
});

test('getIncompleteDocumentInfo detects resumable PDF/text docs accurately', () => {
  const demoDoc = getIncompleteDocumentInfo({
    fileType: 'demo',
    status: 'ready',
    processedChunks: 1,
    totalChunks: 1,
  });
  assert.equal(demoDoc.isIncomplete, false);

  const donePdf = getIncompleteDocumentInfo({
    fileType: 'pdf',
    status: 'ready',
    processedChunks: 3,
    totalChunks: 3,
    chunkRanges: [
      { startPage: 1, endPage: 10, completed: true },
      { startPage: 10, endPage: 19, completed: true },
      { startPage: 19, endPage: 25, completed: true },
    ],
  });
  assert.equal(donePdf.isIncomplete, false);
  assert.equal(donePdf.completedCount, 3);

  const pausedPdf = getIncompleteDocumentInfo({
    fileType: 'pdf',
    status: 'error',
    processedChunks: 1,
    totalChunks: 3,
    chunkRanges: [
      { startPage: 1, endPage: 10, completed: true },
      { startPage: 10, endPage: 19, completed: false },
      { startPage: 19, endPage: 25, completed: false },
    ],
  });
  assert.equal(pausedPdf.isIncomplete, true);
  assert.equal(pausedPdf.completedCount, 1);
  assert.equal(pausedPdf.totalCount, 3);
  assert.equal(pausedPdf.nextChunkIndex, 1);
  assert.equal(pausedPdf.nextChunkLabel, 'Tr.10–19');

  const pausedNoRanges = getIncompleteDocumentInfo({
    fileType: 'markdown',
    status: 'error',
    processedChunks: 0,
    totalChunks: 2,
  });
  assert.equal(pausedNoRanges.isIncomplete, true);
  assert.equal(pausedNoRanges.nextChunkIndex, 0);
  assert.equal(pausedNoRanges.nextChunkLabel, 'Phần 1/2');
});

test('dc-circuits-ch3-ch8 prebuilt pack passes strict schema, LaTeX, topic metadata, and Blitz checks', () => {
  const packPath = path.resolve(
    process.cwd(),
    'public/packs/dc-circuits-ch3-ch8.json'
  );
  const raw = fs.readFileSync(packPath, 'utf8');
  const parsed = parsePrebuiltQuestionsInput(raw);

  assert.equal(parsed.format, 'json');
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.detectedTopics.length, 6);
  assert.equal(parsed.validItems.length, 108);
  assert.ok(parsed.topicMetaByTitle);

  for (const title of parsed.detectedTopics) {
    const meta = parsed.topicMetaByTitle[title.toLowerCase()];
    assert.ok(meta, `Missing topicMeta for ${title}`);
    assert.ok(meta.summary && meta.summary.length > 20);
    assert.ok(
      Array.isArray(meta.keyFormulasLatex) && meta.keyFormulasLatex.length >= 4
    );
    const chapterItems = parsed.validItems.filter(
      (q) => q.topicTitle === title
    );
    assert.equal(chapterItems.length, 18, `Expected 18 items for ${title}`);
    assert.equal(
      chapterItems.filter((q) => q.difficulty === 1).length,
      6,
      `Expected 6 D1 items for ${title}`
    );
    assert.equal(
      chapterItems.filter((q) => q.difficulty === 2).length,
      6,
      `Expected 6 D2 items for ${title}`
    );
    assert.equal(
      chapterItems.filter((q) => q.difficulty === 3).length,
      6,
      `Expected 6 D3 items for ${title}`
    );
  }

  const typeSet = new Set(parsed.validItems.map((q) => q.type));
  assert.deepEqual(
    typeSet,
    new Set(['single_choice', 'multi_choice', 'short_answer', 'spot_the_error'])
  );
  assert.ok(parsed.validItems.filter((q) => q.isFeynmanCheck).length >= 12);

  for (let i = 0; i < parsed.validItems.length; i += 1) {
    const q = parsed.validItems[i];
    const fields = [
      q.stemLatex,
      q.intuitionHintLatex,
      q.stepByStepSolutionLatex,
      ...q.options.flatMap((o) => [o.contentLatex, o.trapDiagnosis]),
      ...q.socraticPrompts,
    ];
    for (const text of fields) {
      assert.equal(
        hasLikelyUnbalancedLatex(text),
        false,
        `Unbalanced LaTeX in q#${i + 1}: ${text.slice(0, 80)}`
      );
    }
  }

  // Verify Quick Blitz selects plenty of short conceptual/formula questions
  const questionRecords: QuestionRecord[] = parsed.validItems.map((item, idx) =>
    makeQuestion({
      id: `dc-q-${idx}`,
      documentId: 'doc-dc',
      topicId: item.topicTitle,
      type: item.type,
      difficulty: item.difficulty as 1 | 2 | 3,
      isFeynmanCheck: item.isFeynmanCheck,
      stemLatex: item.stemLatex,
      options: item.options,
      correctOptionIds: item.correctOptionIds,
    })
  );
  const blitzPicked = selectQuickBlitzQuestions(questionRecords);
  assert.ok(
    blitzPicked.length >= 24,
    `Expected >=24 Blitz questions, got ${blitzPicked.length}`
  );
});

test('compareDocumentGroupsForPicker puts non-empty docs first and sorts newest first', () => {
  const groups = [
    { id: 'empty-new', totalQuestions: 0, doc: { createdAt: 5000, updatedAt: 6000 } },
    { id: 'nonempty-old', totalQuestions: 10, doc: { createdAt: 1000 } },
    { id: 'nonempty-mid', totalQuestions: 5, doc: { createdAt: 2000, updatedAt: 3500 } },
    { id: 'empty-old', totalQuestions: 0, doc: { createdAt: 1500 } },
    { id: 'nonempty-new', totalQuestions: 108, doc: { createdAt: 3000, updatedAt: 4000 } },
  ];
  const sortedIds = [...groups].sort(compareDocumentGroupsForPicker).map((g) => g.id);
  assert.deepEqual(sortedIds, [
    'nonempty-new',
    'nonempty-mid',
    'nonempty-old',
    'empty-new',
    'empty-old',
  ]);
});

test('conceptArcEngine builds ordered Blitz (5-6, no application) & Standard (10/ch ending in application) arcs', () => {
  const packPath = path.resolve(
    process.cwd(),
    'public/packs/dc-circuits-ch3-ch8.json'
  );
  const parsed = parsePrebuiltQuestionsInput(fs.readFileSync(packPath, 'utf8'));
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.validItems.length, 108);

  const topics: TopicRecord[] = parsed.detectedTopics.map((title, idx) => ({
    id: `t-${idx}`,
    documentId: 'doc-dc',
    title,
    orderIndex: idx,
    priorityTag: 'core',
    keyFormulasLatex: [],
    summary: '',
    masteryScore: 0,
    totalAttempts: 0,
    avgResponseMs: 0,
  }));
  const topicIdByTitle = new Map(topics.map((t) => [t.title, t.id]));

  const dcQuestions: QuestionRecord[] = parsed.validItems.map((item, idx) =>
    makeQuestion({
      id: `dc-${idx}`,
      documentId: 'doc-dc',
      topicId: topicIdByTitle.get(item.topicTitle) ?? 't-0',
      type: item.type,
      difficulty: item.difficulty as 1 | 2 | 3,
      isFeynmanCheck: item.isFeynmanCheck,
      trapCategory: item.trapCategory,
      stemLatex: item.stemLatex,
      options: item.options,
      correctOptionIds: item.correctOptionIds,
      stepByStepSolutionLatex: item.stepByStepSolutionLatex,
      conceptStage: item.conceptStage ?? undefined,
      conceptTakeawayLatex: item.conceptTakeawayLatex ?? undefined,
    })
  );

  // Every single one of 108 DC questions has explicit conceptStage & non-empty takeaway
  for (const q of dcQuestions) {
    assert.ok(q.conceptStage && CONCEPT_STAGE_ORDER.includes(q.conceptStage));
    assert.ok(q.conceptTakeawayLatex && q.conceptTakeawayLatex.length >= 12);
    assert.equal(hasLikelyUnbalancedLatex(q.conceptTakeawayLatex), false);
  }

  // Every DC chapter produces a 6-question Blitz arc ordered 1->5 with ZERO application items
  for (const topic of topics) {
    const blitzArc = selectBlitzChapterArc({
      topicId: topic.id,
      questions: dcQuestions,
      targetCount: 6,
    });
    assert.equal(blitzArc.length, 6, `Expected 6 Blitz questions for ${topic.title}`);
    const blitzRanks = blitzArc.map((q) =>
      CONCEPT_STAGE_ORDER.indexOf(inferConceptStage(q))
    );
    assert.ok(
      blitzArc.every((q) => inferConceptStage(q) !== 'application'),
      'Blitz arc must exclude heavy application questions when >=5 concept items exist'
    );
    for (let i = 1; i < blitzRanks.length; i += 1) {
      assert.ok(blitzRanks[i] >= blitzRanks[i - 1], 'Blitz stages must be ascending');
    }

    // Standard Arena (10/ch) returns 10 questions ending with >=2 non-trivial application items
    const standardArc = selectStandardChapterArcs({
      topics,
      selectedTopicIds: [topic.id],
      questions: dcQuestions,
      perChapterCap: 10,
    });
    assert.equal(standardArc.length, 10);
    const tail = standardArc.slice(-3);
    assert.ok(
      tail.every(
        (q) => inferConceptStage(q) === 'application' && q.difficulty >= 2
      ),
      'Standard Arena tail must be non-trivial application questions'
    );
    const stdRanks = standardArc.map((q) =>
      CONCEPT_STAGE_ORDER.indexOf(inferConceptStage(q))
    );
    for (let i = 1; i < stdRanks.length; i += 1) {
      assert.ok(stdRanks[i] >= stdRanks[i - 1], 'Standard stages must be ascending');
    }
  }

  // Verify ALL 24 Demo questions have explicit stage + valid takeaway + 0 unbalanced LaTeX
  assert.equal(DEMO_QUESTIONS.length, 24);
  for (const q of DEMO_QUESTIONS) {
    assert.ok(q.conceptStage && CONCEPT_STAGE_ORDER.includes(q.conceptStage));
    assert.ok(q.conceptTakeawayLatex && q.conceptTakeawayLatex.length >= 12);
    assert.equal(hasLikelyUnbalancedLatex(q.conceptTakeawayLatex), false);
  }

  // Fallback inference & takeaway derivation work on legacy questions without metadata
  const legacySpot = makeQuestion({
    type: 'spot_the_error',
    difficulty: 3,
    options: [
      { id: 'A', contentLatex: 'B1', trapDiagnosis: 'Đúng' },
      { id: 'B', contentLatex: 'B2', trapDiagnosis: 'Sai dấu trừ ở Bước 2 khi chuyển vế.' },
      { id: 'C', contentLatex: 'B3', trapDiagnosis: 'Sai' },
      { id: 'D', contentLatex: 'B4', trapDiagnosis: 'Sai' },
    ],
    correctOptionIds: ['B'],
  });
  assert.equal(inferConceptStage(legacySpot), 'trap');
  assert.match(deriveConceptTakeaway(legacySpot), /Sai dấu trừ/);

  // New AI preset 'concept_core' prioritizes 6-stage conceptual order
  const prompt = buildGenerationOrderPrompt('concept_core');
  assert.match(prompt, /conceptStage/);
  assert.match(prompt, /application/);
});

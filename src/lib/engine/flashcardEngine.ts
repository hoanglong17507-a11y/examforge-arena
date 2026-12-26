import { scheduleBackgroundCloudSync } from '@/lib/cloud/syncEngine';
import { db, ensureUserStats, getTodayIsoDate } from '@/lib/db/dexie';
import { matchesSelectedTopic } from '@/lib/engine/deckBuilder';
import { computeNextDailyStreak } from '@/lib/engine/masteryCalculator';
import { getEffectiveSpendableXp } from '@/lib/engine/petEconomy';
import {
  applyBondDeltaToStats,
  computePetAndCollectionBonus,
} from '@/lib/engine/petDepth';
import { sanitizeLatexInJson } from '@/lib/math/latexSanitizer';
import { createId } from '@/lib/utils/id';
import type {
  CustomFlashcardRecord,
  FlashcardRating,
  FlashcardReviewState,
  QuestionRecord,
  TopicRecord,
} from '@/types/arena';

export type FlashcardSource =
  | 'formula'
  | 'summary'
  | 'question'
  | 'manual'
  | 'ai';

export type FlashcardSourceFilter =
  | 'all'
  | 'theory'
  | 'question'
  | 'custom'
  | 'due';

export interface StudyFlashcard {
  id: string;
  source: FlashcardSource;
  topicId: string;
  topicTitle: string;
  documentId: string;
  tag: string;
  frontLatex: string;
  backLatex: string;
  subNoteLatex?: string;
  isCustom?: boolean;
}

function buildFormulaFrontPrompt(formula: string, topicTitle: string): string {
  const clean = formula.trim();
  const eqIndex = clean.indexOf('=');
  if (eqIndex > 0 && eqIndex < clean.length - 1) {
    const lhs = clean.slice(0, eqIndex).trim();
    if (lhs.length > 0 && lhs.length <= 45) {
      return `**Nhớ nhanh công thức (${topicTitle}):**\n\nViết biểu thức đầy đủ của:\n\n$$${lhs} = \\text{?}$$`;
    }
  }
  return `**Nhớ công thức trọng tâm (${topicTitle}):**\n\nHãy đọc tên, ý nghĩa vật lý / toán học và điều kiện áp dụng của:\n\n$$${clean}$$`;
}

function formatQuestionAnswerBack(question: QuestionRecord): string {
  if (question.type === 'short_answer') {
    const spec = question.shortAnswerSpec;
    if (spec?.numericValue !== undefined) {
      return `**Đáp án:** \`${spec.numericValue}${spec.unit ? ` ${spec.unit}` : ''}\``;
    }
    const texts = spec?.acceptedTexts ?? [];
    return `**Đáp án:** ${texts.join(' / ') || 'Xem lời giải chi tiết'}`;
  }
  const correctOpts = question.options.filter((o) =>
    question.correctOptionIds.includes(o.id)
  );
  if (correctOpts.length === 0) return '**Đáp án:** Xem lời giải bên dưới';
  return correctOpts
    .map((o) => `- **${o.id}.** ${o.contentLatex}`)
    .join('\n');
}

/**
 * Zero-token automatic flashcard generation from already-extracted topics & questions.
 */
export function buildAutoFlashcards(
  topics: TopicRecord[],
  questions: QuestionRecord[]
): StudyFlashcard[] {
  const cards: StudyFlashcard[] = [];
  const topicMap = new Map(topics.map((t) => [t.id, t]));

  for (const topic of topics) {
    if (topic.summary && topic.summary.trim().length > 0) {
      const formulasPreview =
        topic.keyFormulasLatex.length > 0
          ? `\n\n**Công thức nền tảng:**\n${topic.keyFormulasLatex
              .slice(0, 3)
              .map((f) => `$$${f}$$`)
              .join('\n')}`
          : '';
      cards.push({
        id: `fc-sum-${topic.id}`,
        source: 'summary',
        topicId: topic.id,
        topicTitle: topic.title,
        documentId: topic.documentId,
        tag: 'Bản chất chương',
        frontLatex: `**Tóm tắt trọng tâm & ý nghĩa cốt lõi:**\n\n### ${topic.title}\n\nBạn nhớ được những nguyên lý và đại lượng nào của phần này?`,
        backLatex: `${topic.summary}${formulasPreview}`,
      });
    }

    topic.keyFormulasLatex.forEach((formula, idx) => {
      const trimmed = formula.trim();
      if (!trimmed) return;
      cards.push({
        id: `fc-form-${topic.id}-${idx}`,
        source: 'formula',
        topicId: topic.id,
        topicTitle: topic.title,
        documentId: topic.documentId,
        tag: 'Công thức SI',
        frontLatex: buildFormulaFrontPrompt(trimmed, topic.title),
        backLatex: `$$${trimmed}$$`,
        subNoteLatex: topic.summary
          ? `**Ngữ cảnh:** ${topic.summary}`
          : undefined,
      });
    });
  }

  for (const q of questions) {
    if (q.parentQuestionId) continue;
    const topic = topicMap.get(q.topicId);
    cards.push({
      id: `fc-q-${q.id}`,
      source: 'question',
      topicId: q.topicId,
      topicTitle: topic?.title ?? 'Kiến thức tổng hợp',
      documentId: q.documentId,
      tag: q.trapCategory || 'Ôn bẫy đề thi',
      frontLatex: `${q.stemLatex}\n\n*(Thử nhẩm đáp án và bẫy trước khi lật thẻ)*`,
      backLatex: `${formatQuestionAnswerBack(q)}\n\n---\n${q.stepByStepSolutionLatex}`,
      subNoteLatex: q.intuitionHintLatex
        ? `**Trực giác nhanh:** ${q.intuitionHintLatex}`
        : undefined,
    });
  }

  return cards;
}

export function buildFlashcardDeck(params: {
  topics: TopicRecord[];
  questions: QuestionRecord[];
  customFlashcards?: CustomFlashcardRecord[];
  selectedTopicIds: string[];
  validTopicIds: Set<string>;
  sourceFilter: FlashcardSourceFilter;
  reviewMap?: Record<string, FlashcardReviewState>;
  nowMs?: number;
}): StudyFlashcard[] {
  const {
    topics,
    questions,
    customFlashcards = [],
    selectedTopicIds,
    validTopicIds,
    sourceFilter,
    reviewMap = {},
    nowMs = Date.now(),
  } = params;

  const topicMap = new Map(topics.map((t) => [t.id, t]));
  const autoCards = buildAutoFlashcards(topics, questions);

  const customStudyCards: StudyFlashcard[] = customFlashcards
    .filter((c) => !c.deletedAt)
    .map((c) => {
      const t = topicMap.get(c.topicId);
      return {
        id: c.id,
        source: c.source,
        topicId: c.topicId,
        topicTitle: t?.title ?? 'Thẻ tự tạo',
        documentId: c.documentId ?? t?.documentId ?? '',
        tag: c.tag || (c.source === 'ai' ? 'AI Flashcard' : 'Thẻ tự tạo'),
        frontLatex: c.frontLatex,
        backLatex: c.backLatex,
        isCustom: true,
      };
    });

  const combined = [...customStudyCards, ...autoCards];

  const scoped = combined.filter((card) => {
    if (selectedTopicIds.length > 0) {
      const matched = matchesSelectedTopic(
        { topicId: card.topicId, documentId: card.documentId },
        selectedTopicIds,
        validTopicIds
      );
      if (!matched) return false;
    }

    if (sourceFilter === 'theory') {
      return card.source === 'formula' || card.source === 'summary';
    }
    if (sourceFilter === 'question') {
      return card.source === 'question';
    }
    if (sourceFilter === 'custom') {
      return card.source === 'manual' || card.source === 'ai';
    }
    if (sourceFilter === 'due') {
      const rev = reviewMap[card.id];
      return !rev || rev.nextReviewAt <= nowMs || rev.rating !== 'known';
    }
    return true;
  });

  // Sort: due/forgot first -> unreviewed -> fuzzy -> known later
  return scoped.sort((a, b) => {
    const ra = reviewMap[a.id];
    const rb = reviewMap[b.id];
    const scoreOf = (r?: FlashcardReviewState) => {
      if (!r) return 1; // new
      if (r.rating === 'forgot' || r.nextReviewAt <= nowMs) return 0; // due
      if (r.rating === 'fuzzy') return 2;
      return 3; // known
    };
    const sa = scoreOf(ra);
    const sb = scoreOf(rb);
    if (sa !== sb) return sa - sb;
    // Prioritize theory/custom cards slightly ahead of question cards when tied
    const typePriority = (src: FlashcardSource) =>
      src === 'manual' || src === 'ai'
        ? 0
        : src === 'formula' || src === 'summary'
          ? 1
          : 2;
    return typePriority(a.source) - typePriority(b.source);
  });
}

export function computeNextFlashcardReview(
  prev: FlashcardReviewState | undefined,
  rating: FlashcardRating,
  cardId: string,
  nowMs = Date.now(),
  todayIso = getTodayIsoDate()
): { nextState: FlashcardReviewState; xpAwarded: number } {
  const dayMs = 24 * 60 * 60 * 1000;
  let intervalDays = 0;
  let reps = prev?.reps ?? 0;
  let nextReviewAt = nowMs;
  let baseXp = 0;

  if (rating === 'forgot') {
    intervalDays = 0;
    reps = 0;
    nextReviewAt = nowMs + 10 * 60 * 1000;
    baseXp = 0;
  } else if (rating === 'fuzzy') {
    intervalDays = 1;
    reps = Math.max(1, reps);
    nextReviewAt = nowMs + dayMs;
    baseXp = 4;
  } else {
    intervalDays =
      prev && prev.intervalDays >= 1
        ? Math.min(14, Math.max(3, prev.intervalDays * 2))
        : 3;
    reps += 1;
    nextReviewAt = nowMs + intervalDays * dayMs;
    baseXp = 8;
  }

  // Anti-farm daily cap: award XP at most once per card per calendar day
  const alreadyRewardedToday = prev?.lastXpDate === todayIso;
  const xpAwarded = alreadyRewardedToday ? 0 : baseXp;

  const nextState: FlashcardReviewState = {
    cardId,
    rating,
    intervalDays,
    reps,
    nextReviewAt,
    lastReviewedAt: nowMs,
    lastXpDate: xpAwarded > 0 ? todayIso : prev?.lastXpDate,
  };

  return { nextState, xpAwarded };
}

export async function recordFlashcardReview(
  cardId: string,
  rating: FlashcardRating,
  nowMs = Date.now()
): Promise<{ xpEarned: number; nextState: FlashcardReviewState }> {
  const todayIso = getTodayIsoDate();
  await ensureUserStats();

  let finalXp = 0;
  let finalState: FlashcardReviewState | null = null;

  await db.transaction('rw', db.userStats, async () => {
    const stats = await db.userStats.get('singleton');
    if (!stats) return;
    const prevMap = stats.flashcardReviews ?? {};
    const { nextState, xpAwarded: baseXp } = computeNextFlashcardReview(
      prevMap[cardId],
      rating,
      cardId,
      nowMs,
      todayIso
    );
    const petBonus = computePetAndCollectionBonus(stats, {
      activity: 'flashcard',
    });
    const { finalXp: boostedXp } = petBonus.apply(baseXp);
    const bondRes = applyBondDeltaToStats(stats, boostedXp > 0 ? 2 : 1, {
      now: nowMs,
    });
    finalXp = boostedXp;
    finalState = nextState;

    const nextStreak = computeNextDailyStreak(
      stats.lastStudyDate,
      stats.currentDailyStreak,
      todayIso
    );

    await db.userStats.put({
      ...stats,
      totalXp: stats.totalXp + boostedXp,
      spendableXp: getEffectiveSpendableXp(stats) + boostedXp,
      petBonds: bondRes.nextPetBonds,
      currentDailyStreak: nextStreak,
      lastStudyDate: todayIso,
      lastStudyAt: nowMs,
      flashcardReviews: {
        ...prevMap,
        [cardId]: nextState,
      },
      updatedAt: nowMs,
    });
  });

  scheduleBackgroundCloudSync();

  return {
    xpEarned: finalXp,
    nextState:
      finalState ??
      computeNextFlashcardReview(undefined, rating, cardId, nowMs, todayIso)
        .nextState,
  };
}

export async function saveCustomFlashcard(input: {
  topicId: string;
  documentId?: string;
  courseId?: string;
  frontLatex: string;
  backLatex: string;
  tag?: string;
  source?: 'manual' | 'ai';
}): Promise<CustomFlashcardRecord> {
  const front = sanitizeLatexInJson(input.frontLatex.trim());
  const back = sanitizeLatexInJson(input.backLatex.trim());
  if (!front || !back) {
    throw new Error('Mặt trước và Mặt sau thẻ không được để trống.');
  }
  const now = Date.now();
  const card: CustomFlashcardRecord = {
    id: createId('fc'),
    courseId: input.courseId,
    topicId: input.topicId,
    documentId: input.documentId,
    frontLatex: front,
    backLatex: back,
    tag: input.tag?.trim() || 'Thẻ tự tạo',
    source: input.source ?? 'manual',
    createdAt: now,
    updatedAt: now,
  };

  await ensureUserStats();
  await db.userStats
    .where('id')
    .equals('singleton')
    .modify((s) => {
      s.customFlashcards = [...(s.customFlashcards ?? []), card];
      s.updatedAt = now;
    });

  scheduleBackgroundCloudSync();
  return card;
}

export async function deleteCustomFlashcard(cardId: string): Promise<void> {
  const now = Date.now();
  await ensureUserStats();
  await db.userStats
    .where('id')
    .equals('singleton')
    .modify((s) => {
      s.customFlashcards = (s.customFlashcards ?? []).map((c) =>
        c.id === cardId ? { ...c, deletedAt: now, updatedAt: now } : c
      );
      s.updatedAt = now;
    });
  scheduleBackgroundCloudSync();
}

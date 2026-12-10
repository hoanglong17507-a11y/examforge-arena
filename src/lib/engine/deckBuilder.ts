import type { QuestionRecord, QuestionType } from '@/types/arena';

export const UNASSIGNED_TOPIC_PREFIX = '__doc_unassigned__:';

export function makeUnassignedTopicId(documentId: string): string {
  return `${UNASSIGNED_TOPIC_PREFIX}${documentId}`;
}

export function isUnassignedTopicId(topicId: string): boolean {
  return topicId.startsWith(UNASSIGNED_TOPIC_PREFIX);
}

/**
 * Checks whether a question matches the user's selected chapter/file IDs.
 * Strictly returns false when selectedTopicIds is empty (no auto-select-all).
 */
export function matchesSelectedTopic(
  question: QuestionRecord,
  selectedTopicIds: string[],
  validTopicIds: Set<string>
): boolean {
  if (selectedTopicIds.length === 0) return false;

  if (question.topicId && selectedTopicIds.includes(question.topicId)) {
    return true;
  }

  // Fallback for legacy PDF questions imported without a valid topicId
  if (!question.topicId || !validTopicIds.has(question.topicId)) {
    return selectedTopicIds.includes(makeUnassignedTopicId(question.documentId));
  }

  return false;
}

function shuffleInPlace<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

const FORMAT_ORDER: QuestionType[] = [
  'single_choice',
  'multi_choice',
  'short_answer',
  'spot_the_error',
];

/**
 * Shuffles questions within each format bucket and interleaves round-robin
 * across formats so multi-format selections mix naturally during gameplay.
 */
export function interleaveQuestionsByType(
  questions: QuestionRecord[]
): QuestionRecord[] {
  if (questions.length <= 1) return [...questions];

  const buckets = new Map<QuestionType, QuestionRecord[]>();
  for (const type of FORMAT_ORDER) {
    buckets.set(type, []);
  }
  for (const q of questions) {
    const list = buckets.get(q.type);
    if (list) {
      list.push(q);
    } else {
      buckets.set(q.type, [q]);
    }
  }

  const activeBuckets: QuestionRecord[][] = [];
  for (const type of FORMAT_ORDER) {
    const bucket = buckets.get(type);
    if (bucket && bucket.length > 0) {
      activeBuckets.push(shuffleInPlace(bucket));
    }
  }

  const interleaved: QuestionRecord[] = [];
  let cursor = 0;
  let addedInRound = true;
  while (addedInRound) {
    addedInRound = false;
    for (const bucket of activeBuckets) {
      if (cursor < bucket.length) {
        interleaved.push(bucket[cursor]);
        addedInRound = true;
      }
    }
    cursor += 1;
  }

  return interleaved;
}

/**
 * Orders Boss Battle questions with higher difficulty tiers prioritized inside
 * each selected format bucket, then round-robin interleaves across formats.
 */
export function interleaveBossQuestions(
  questions: QuestionRecord[]
): QuestionRecord[] {
  if (questions.length <= 1) return [...questions];

  const buckets = new Map<QuestionType, QuestionRecord[]>();
  for (const type of FORMAT_ORDER) {
    buckets.set(type, []);
  }
  for (const q of questions) {
    buckets.get(q.type)?.push(q);
  }

  const activeBuckets: QuestionRecord[][] = [];
  for (const type of FORMAT_ORDER) {
    const bucket = buckets.get(type);
    if (!bucket || bucket.length === 0) continue;

    // Shuffle within same difficulty tier while keeping tier 3 -> 2 -> 1 priority
    const tier3 = shuffleInPlace(bucket.filter((q) => q.difficulty === 3));
    const tier2 = shuffleInPlace(bucket.filter((q) => q.difficulty === 2));
    const tier1 = shuffleInPlace(bucket.filter((q) => q.difficulty === 1));
    activeBuckets.push([...tier3, ...tier2, ...tier1]);
  }

  const interleaved: QuestionRecord[] = [];
  let cursor = 0;
  let addedInRound = true;
  while (addedInRound) {
    addedInRound = false;
    for (const bucket of activeBuckets) {
      if (cursor < bucket.length) {
        interleaved.push(bucket[cursor]);
        addedInRound = true;
      }
    }
    cursor += 1;
  }

  return interleaved;
}

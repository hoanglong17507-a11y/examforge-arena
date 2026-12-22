import type {
  DocumentRecord,
  QuestionRecord,
  QuestionType,
} from '@/types/arena';

export function compareDocumentGroupsForPicker(
  a: {
    totalQuestions: number;
    doc: Pick<DocumentRecord, 'createdAt' | 'updatedAt'>;
  },
  b: {
    totalQuestions: number;
    doc: Pick<DocumentRecord, 'createdAt' | 'updatedAt'>;
  }
): number {
  const aHas = a.totalQuestions > 0;
  const bHas = b.totalQuestions > 0;
  if (aHas !== bHas) {
    return aHas ? -1 : 1;
  }
  const aTime = a.doc.updatedAt ?? a.doc.createdAt ?? 0;
  const bTime = b.doc.updatedAt ?? b.doc.createdAt ?? 0;
  return bTime - aTime;
}

const UNASSIGNED_TOPIC_PREFIX = '__doc_unassigned__:';

export function makeUnassignedTopicId(documentId: string): string {
  return `${UNASSIGNED_TOPIC_PREFIX}${documentId}`;
}

/**
 * Checks whether a question matches the user's selected chapter/file IDs.
 * Strictly returns false when selectedTopicIds is empty (no auto-select-all).
 */
export function matchesSelectedTopic(
  question: Pick<QuestionRecord, 'topicId' | 'documentId'>,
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

const BLITZ_CONCEPT_FORMULA_REGEX =
  /công thức|biểu thức|biến đổi|định luật|định lý|tỉ lệ|tỷ lệ|quan hệ|hệ thức|điều kiện|đơn vị|bản chất|nguyên lý|ý nghĩa|tăng gấp|giảm|phụ thuộc|phương trình|đạo hàm|tích phân|tổng trở|cộng hưởng/i;

function measureCleanTextLength(latex: string): number {
  return latex
    .replace(/\$\$?/g, '')
    .replace(/\\(?:mathrm|text|mathbf|boldsymbol|vec|hat|bar|left|right|displaystyle)\b/g, '')
    .replace(/\\[a-zA-Z]+/g, 'x')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim().length;
}

function hasHeavyVisualBlock(text: string): boolean {
  return (
    /\|[\s:-]+\|/.test(text) ||
    /```/.test(text) ||
    /\\begin\{(?:pmatrix|bmatrix|vmatrix|matrix|cases|array)\}/.test(text)
  );
}

function isConceptOrFormulaBlitzQuestion(q: QuestionRecord): boolean {
  if (q.difficulty === 1 || q.isFeynmanCheck) {
    return true;
  }
  if (q.difficulty === 2) {
    const hasMathOrKeyword =
      q.stemLatex.includes('$') ||
      q.stemLatex.includes('\\') ||
      BLITZ_CONCEPT_FORMULA_REGEX.test(q.stemLatex);
    if (!hasMathOrKeyword) return false;

    const multiDigitNums = new Set(q.stemLatex.match(/\d{2,}/g) ?? []);
    return multiDigitNums.size < 4;
  }
  return false;
}

/**
 * Selects fast, short single-choice questions focused on chapter essence
 * and formula transformations for Quick Blitz (60s), with graceful fallback
 * so small courses never end up with an empty deck.
 */
export function selectQuickBlitzQuestions(
  questions: QuestionRecord[]
): QuestionRecord[] {
  const singleChoice = questions.filter((q) => q.type === 'single_choice');

  const tier1 = singleChoice.filter(
    (q) =>
      !hasHeavyVisualBlock(q.stemLatex) &&
      measureCleanTextLength(q.stemLatex) <= 220 &&
      q.options.every((opt) => measureCleanTextLength(opt.contentLatex) <= 140) &&
      isConceptOrFormulaBlitzQuestion(q)
  );

  if (tier1.length >= 5) {
    return shuffleInPlace(tier1);
  }

  const tier1Ids = new Set(tier1.map((q) => q.id));
  const tier2 = singleChoice.filter(
    (q) =>
      !tier1Ids.has(q.id) &&
      !hasHeavyVisualBlock(q.stemLatex) &&
      measureCleanTextLength(q.stemLatex) <= 280 &&
      q.difficulty <= 2
  );

  if (tier1.length + tier2.length > 0) {
    return [...shuffleInPlace(tier1), ...shuffleInPlace(tier2)];
  }

  if (singleChoice.length > 0) {
    return [...singleChoice].sort((a, b) => {
      if (a.difficulty !== b.difficulty) return a.difficulty - b.difficulty;
      return (
        measureCleanTextLength(a.stemLatex) -
        measureCleanTextLength(b.stemLatex)
      );
    });
  }

  return interleaveQuestionsByType(questions);
}

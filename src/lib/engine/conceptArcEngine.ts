import { makeUnassignedTopicId, matchesSelectedTopic } from '@/lib/engine/deckBuilder';
import type {
  ConceptStage,
  QuestionRecord,
  QuestionType,
  TopicRecord,
} from '@/types/arena';

export const CONCEPT_STAGE_ORDER: readonly ConceptStage[] = [
  'origin',
  'formula',
  'intuition',
  'boundary',
  'trap',
  'application',
];

export const BLITZ_STAGE_ORDER: readonly ConceptStage[] = [
  'origin',
  'formula',
  'intuition',
  'boundary',
  'trap',
];

export interface ConceptStageMeta {
  stage: ConceptStage;
  stepNum: number;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  dotActiveClass: string;
  accentHex: string;
}

export const CONCEPT_STAGE_META: Record<ConceptStage, ConceptStageMeta> = {
  origin: {
    stage: 'origin',
    stepNum: 1,
    label: 'Gốc rễ & Ý nghĩa',
    shortLabel: 'Gốc',
    description: 'Vì sao khái niệm / định luật này tồn tại và giải quyết bài toán gì.',
    badgeClass: 'border-[#18181B] bg-[#EDE9FE] text-[#5B21B6]',
    dotActiveClass: 'bg-[#7C3AED] text-white border-[#18181B]',
    accentHex: '#7C3AED',
  },
  formula: {
    stage: 'formula',
    stepNum: 2,
    label: 'Công thức Cốt lõi',
    shortLabel: 'C.thức',
    description: 'Hệ thức chuẩn SI, cấu trúc ma trận và mối liên hệ đại lượng.',
    badgeClass: 'border-[#18181B] bg-[#DBEAFE] text-[#1D4ED8]',
    dotActiveClass: 'bg-[#2563EB] text-white border-[#18181B]',
    accentHex: '#2563EB',
  },
  intuition: {
    stage: 'intuition',
    stepNum: 3,
    label: 'Trực giác Biến thiên',
    shortLabel: 'T.giác',
    description: 'Hiểu bản chất Feynman: tham số X tăng/giảm thì kết quả đổi ra sao.',
    badgeClass: 'border-[#18181B] bg-[#D1FAE5] text-[#065F46]',
    dotActiveClass: 'bg-[#10B981] text-[#18181B] border-[#18181B]',
    accentHex: '#10B981',
  },
  boundary: {
    stage: 'boundary',
    stepNum: 4,
    label: 'Điều kiện & Giới hạn',
    shortLabel: 'G.hạn',
    description: 'Khi nào định lý đúng, khi nào sụp đổ (t=+0, t→∞, suy biến, bão hòa).',
    badgeClass: 'border-[#18181B] bg-[#FEF3C7] text-[#92400E]',
    dotActiveClass: 'bg-[#F59E0B] text-[#18181B] border-[#18181B]',
    accentHex: '#F59E0B',
  },
  trap: {
    stage: 'trap',
    stepNum: 5,
    label: 'Bẫy Tự luận',
    shortLabel: 'Bẫy',
    description: 'Ngược dấu, lỗi bước giải, đổi đơn vị SI và bẫy đề thi kinh điển.',
    badgeClass: 'border-[#18181B] bg-[#FFE4E6] text-[#BE123C]',
    dotActiveClass: 'bg-[#F43F5E] text-white border-[#18181B]',
    accentHex: '#F43F5E',
  },
  application: {
    stage: 'application',
    stepNum: 6,
    label: 'Vận dụng Bản chất',
    shortLabel: 'V.dụng',
    description: 'Tính toán có chiều sâu: phải nhìn thấu bản chất trước mới giải gọn.',
    badgeClass: 'border-[#18181B] bg-[#FFEDD5] text-[#9A3412]',
    dotActiveClass: 'bg-[#EA580C] text-white border-[#18181B]',
    accentHex: '#EA580C',
  },
};

const VALID_STAGES = new Set<string>(CONCEPT_STAGE_ORDER);

export function normalizeConceptStage(raw: unknown): ConceptStage | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().toLowerCase();
  if (VALID_STAGES.has(trimmed)) {
    return trimmed as ConceptStage;
  }
  return undefined;
}

function getStageRank(stage: ConceptStage): number {
  return CONCEPT_STAGE_ORDER.indexOf(stage);
}

const BOUNDARY_RE =
  /điều kiện|giới hạn|suy biến|liên tục|bão hòa|kỳ dị|đầu mút|xác lập|chỉ áp dụng|không thể|mạch phẳng|lý tưởng|t\s*=\s*\+?0|t\s*\\to\s*\\infty|5\\tau|dc\b/i;
const FORMULA_RE =
  /công thức|biểu thức|hệ thức|ma trận|phương trình đặc trưng|khai triển|hằng số thời gian|độ lợi|quan hệ/i;
const TRAP_RE =
  /bẫy|ngược dấu|sai lầm|nhầm|lỗi|đối ngẫu|quên|vi phạm|không đối xứng|không được/i;
const ORIGIN_RE =
  /bản chất|định luật|định lý|ý nghĩa|nền tảng|vai trò|công dụng|nên chọn|cặp định luật/i;

export function inferConceptStage(
  q: Pick<
    QuestionRecord,
    | 'conceptStage'
    | 'type'
    | 'difficulty'
    | 'isFeynmanCheck'
    | 'trapCategory'
    | 'stemLatex'
  >
): ConceptStage {
  const explicit = normalizeConceptStage(q.conceptStage);
  if (explicit) return explicit;

  if (q.type === 'spot_the_error') return 'trap';
  if (q.type === 'short_answer') return 'application';
  if (q.isFeynmanCheck) return 'intuition';

  const text = `${q.trapCategory} ${q.stemLatex}`;
  if (BOUNDARY_RE.test(text)) return 'boundary';
  if (TRAP_RE.test(q.trapCategory)) return 'trap';
  if (FORMULA_RE.test(text)) return 'formula';
  if (ORIGIN_RE.test(text)) return 'origin';

  if (q.difficulty === 1) return 'origin';
  if (q.difficulty === 2) return 'application';
  return 'trap';
}

function cleanOneLineTakeaway(raw: string): string {
  const cleaned = raw
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.replace(/^[-*•]\s*/, '').trim())
    .find((line) => line.length >= 6);
  if (!cleaned) return '';
  // Avoid cutting inside $...$ math expressions
  if (cleaned.length <= 210) return cleaned;
  const cut = cleaned.slice(0, 200);
  const dollarCount = (cut.match(/(?<!\\)\$/g) ?? []).length;
  if (dollarCount % 2 === 1) {
    const closing = cleaned.indexOf('$', 200);
    if (closing !== -1 && closing <= 260) {
      return `${cleaned.slice(0, closing + 1)}…`;
    }
    return cleaned;
  }
  return `${cut.replace(/\s+\S*$/, '')}…`;
}

export function deriveConceptTakeaway(
  q: Pick<
    QuestionRecord,
    | 'conceptTakeawayLatex'
    | 'stepByStepSolutionLatex'
    | 'options'
    | 'correctOptionIds'
    | 'trapCategory'
  >
): string {
  const explicit = q.conceptTakeawayLatex?.trim();
  if (explicit) return explicit;

  const firstCorrect = q.options.find((o) =>
    q.correctOptionIds.includes(o.id)
  );
  if (firstCorrect?.trapDiagnosis && firstCorrect.trapDiagnosis.length >= 12) {
    return cleanOneLineTakeaway(
      firstCorrect.trapDiagnosis.replace(/^(?:Chính xác|Đúng)[!:,.\s]*/i, '')
    );
  }

  const fromSolution = cleanOneLineTakeaway(q.stepByStepSolutionLatex);
  if (fromSolution) return fromSolution;

  return `Trọng tâm: ${q.trapCategory}.`;
}

function measureShortScore(q: QuestionRecord): number {
  const stemLen = q.stemLatex.replace(/\$\$?/g, '').length;
  const hasHeavyBlock =
    /\|[\s:-]+\|/.test(q.stemLatex) ||
    /\\begin\{(?:pmatrix|bmatrix|vmatrix|matrix|cases|array)\}/.test(
      q.stemLatex
    );
  return (hasHeavyBlock ? 500 : 0) + stemLen;
}

const FORMAT_ORDER: readonly QuestionType[] = [
  'single_choice',
  'multi_choice',
  'short_answer',
  'spot_the_error',
];

function interleaveByFormat(items: QuestionRecord[]): QuestionRecord[] {
  const buckets = FORMAT_ORDER.map((t) => items.filter((q) => q.type === t)).filter(
    (b) => b.length > 0
  );
  const out: QuestionRecord[] = [];
  let idx = 0;
  let pushed = true;
  while (pushed) {
    pushed = false;
    for (const b of buckets) {
      if (idx < b.length) {
        out.push(b[idx]);
        pushed = true;
      }
    }
    idx += 1;
  }
  return out;
}

function pickByStageCoverage(
  candidates: QuestionRecord[],
  stageOrder: readonly ConceptStage[],
  count: number,
  sortWithinStage: (a: QuestionRecord, b: QuestionRecord) => number
): QuestionRecord[] {
  const buckets = new Map<ConceptStage, QuestionRecord[]>();
  for (const s of stageOrder) buckets.set(s, []);
  for (const q of candidates) {
    const s = inferConceptStage(q);
    if (!buckets.has(s)) continue;
    buckets.get(s)!.push(q);
  }
  for (const list of buckets.values()) {
    list.sort(sortWithinStage);
  }

  const picked: QuestionRecord[] = [];
  const usedIds = new Set<string>();
  let round = 0;
  while (picked.length < count) {
    let added = false;
    for (const s of stageOrder) {
      if (picked.length >= count) break;
      const list = buckets.get(s) ?? [];
      if (round < list.length) {
        const candidate = list[round];
        if (!usedIds.has(candidate.id)) {
          picked.push(candidate);
          usedIds.add(candidate.id);
          added = true;
        }
      }
    }
    if (!added) break;
    round += 1;
  }
  return picked;
}

/**
 * Selects a finite 5-6 question ordered conceptual arc for Blitz mode:
 * strictly follows origin -> formula -> intuition -> boundary -> trap,
 * avoiding heavy calculation (`application`) unless the chapter has too few items.
 */
export function selectBlitzChapterArc(params: {
  topicId: string;
  questions: QuestionRecord[];
  targetCount?: number;
}): QuestionRecord[] {
  const { topicId, questions, targetCount = 6 } = params;
  const chapterQs = questions.filter(
    (q) => !q.parentQuestionId && q.topicId === topicId
  );
  if (chapterQs.length === 0) return [];

  const nonAppSingleShort = chapterQs.filter(
    (q) =>
      q.type === 'single_choice' &&
      inferConceptStage(q) !== 'application' &&
      measureShortScore(q) <= 320
  );

  let pool: QuestionRecord[] = nonAppSingleShort;
  if (pool.length < 5) {
    const nonAppAnySingle = chapterQs.filter(
      (q) => q.type === 'single_choice' && inferConceptStage(q) !== 'application'
    );
    pool = nonAppAnySingle;
  }
  if (pool.length < 5) {
    const nonAppAny = chapterQs.filter(
      (q) => inferConceptStage(q) !== 'application'
    );
    pool = nonAppAny;
  }
  if (pool.length < 5) {
    pool = chapterQs;
  }

  const picked = pickByStageCoverage(
    pool,
    CONCEPT_STAGE_ORDER,
    targetCount,
    (a, b) => {
      if (a.type === 'single_choice' && b.type !== 'single_choice') return -1;
      if (b.type === 'single_choice' && a.type !== 'single_choice') return 1;
      if (a.difficulty !== b.difficulty) return a.difficulty - b.difficulty;
      return measureShortScore(a) - measureShortScore(b);
    }
  );

  // If pool had non-application stages and we want to strictly exclude application when >=5 found
  const withoutApp = picked.filter(
    (q) => inferConceptStage(q) !== 'application'
  );
  const finalSelection = withoutApp.length >= 5 ? withoutApp : picked;

  return [...finalSelection].sort((a, b) => {
    const stageDiff =
      getStageRank(inferConceptStage(a)) - getStageRank(inferConceptStage(b));
    if (stageDiff !== 0) return stageDiff;
    return a.difficulty - b.difficulty;
  });
}

function buildOneStandardChapterArc(
  chapterQs: QuestionRecord[],
  perChapterCap: number | 'all'
): QuestionRecord[] {
  if (chapterQs.length === 0) return [];

  if (perChapterCap === 'all' || chapterQs.length <= perChapterCap) {
    const byStage = new Map<ConceptStage, QuestionRecord[]>();
    for (const s of CONCEPT_STAGE_ORDER) byStage.set(s, []);
    for (const q of chapterQs) {
      byStage.get(inferConceptStage(q))!.push(q);
    }
    const ordered: QuestionRecord[] = [];
    for (const s of CONCEPT_STAGE_ORDER) {
      const stageItems = byStage.get(s) ?? [];
      ordered.push(
        ...interleaveByFormat(
          [...stageItems].sort((a, b) => a.difficulty - b.difficulty)
        )
      );
    }
    return ordered;
  }

  const cap = Math.max(1, perChapterCap);
  const appCandidates = [...chapterQs]
    .filter((q) => inferConceptStage(q) === 'application')
    .sort((a, b) => {
      // Prefer meaningful calculation difficulty >= 2 (non-trivial!)
      if (b.difficulty !== a.difficulty) return b.difficulty - a.difficulty;
      return a.type === 'short_answer' ? -1 : b.type === 'short_answer' ? 1 : 0;
    });

  const conceptCandidates = chapterQs.filter(
    (q) => inferConceptStage(q) !== 'application'
  );

  // Reserve ~30% at the end (2..4 questions for cap 8..12) for non-trivial application
  const desiredAppQuota = Math.max(2, Math.round(cap * 0.3));
  const appQuota = Math.min(appCandidates.length, desiredAppQuota, cap);
  const conceptQuota = cap - appQuota;

  const pickedConcept = pickByStageCoverage(
    conceptCandidates,
    BLITZ_STAGE_ORDER,
    conceptQuota,
    (a, b) => {
      if (a.difficulty !== b.difficulty) return a.difficulty - b.difficulty;
      return FORMAT_ORDER.indexOf(a.type) - FORMAT_ORDER.indexOf(b.type);
    }
  );

  let pickedApp = interleaveByFormat(appCandidates).slice(0, appQuota);
  // If chapter didn't have enough conceptual items to reach cap, top up from remaining applications
  if (pickedConcept.length + pickedApp.length < cap) {
    const usedIds = new Set([
      ...pickedConcept.map((q) => q.id),
      ...pickedApp.map((q) => q.id),
    ]);
    const leftovers = appCandidates.filter((q) => !usedIds.has(q.id));
    pickedApp = [
      ...pickedApp,
      ...leftovers.slice(0, cap - pickedConcept.length - pickedApp.length),
    ];
  }

  // Sort conceptual items strictly 1 -> 5 (interleaving formats within same stage)
  const orderedConcepts: QuestionRecord[] = [];
  for (const stage of BLITZ_STAGE_ORDER) {
    const inStage = pickedConcept.filter((q) => inferConceptStage(q) === stage);
    orderedConcepts.push(...interleaveByFormat(inStage));
  }

  return [...orderedConcepts, ...pickedApp];
}

/**
 * Builds ordered 6-stage chapter arcs for Standard Arena:
 * Each selected chapter walks from origin -> formula -> intuition -> boundary -> trap
 * and finishes with 2-4 non-trivial `application` questions when perChapterCap is 8/10/12.
 */
export function selectStandardChapterArcs(params: {
  topics: TopicRecord[];
  selectedTopicIds: string[];
  questions: QuestionRecord[];
  perChapterCap?: number | 'all';
}): QuestionRecord[] {
  const { topics, selectedTopicIds, questions, perChapterCap = 10 } = params;
  if (selectedTopicIds.length === 0 || questions.length === 0) return [];

  const validTopicIds = new Set(topics.map((t) => t.id));
  const selectedSet = new Set(selectedTopicIds);

  const orderedTopics = [...topics]
    .filter((t) => selectedSet.has(t.id))
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const usedIds = new Set<string>();
  const result: QuestionRecord[] = [];

  for (const topic of orderedTopics) {
    const chapterQs = questions.filter(
      (q) => !q.parentQuestionId && q.topicId === topic.id && !usedIds.has(q.id)
    );
    const arc = buildOneStandardChapterArc(chapterQs, perChapterCap);
    for (const q of arc) {
      usedIds.add(q.id);
      result.push(q);
    }
  }

  // Include any legacy unassigned buckets selected explicitly
  const unassignedKeys = selectedTopicIds.filter((id) =>
    id.startsWith(makeUnassignedTopicId(''))
  );
  for (const key of unassignedKeys) {
    const bucketQs = questions.filter(
      (q) =>
        !q.parentQuestionId &&
        !usedIds.has(q.id) &&
        matchesSelectedTopic(q, [key], validTopicIds)
    );
    const arc = buildOneStandardChapterArc(bucketQs, perChapterCap);
    for (const q of arc) {
      usedIds.add(q.id);
      result.push(q);
    }
  }

  // Safety catch: if caller passed raw filtered questions whose topicId wasn't in `topics`
  if (result.length === 0 && questions.length > 0) {
    const fallbackQs = questions.filter(
      (q) =>
        !q.parentQuestionId &&
        matchesSelectedTopic(q, selectedTopicIds, validTopicIds)
    );
    return buildOneStandardChapterArc(fallbackQs, perChapterCap);
  }

  return result;
}

export function pickDefaultBlitzTopic(
  topics: TopicRecord[],
  questions: QuestionRecord[]
): TopicRecord | null {
  const countByTopic = new Map<string, number>();
  for (const q of questions) {
    if (q.parentQuestionId || !q.topicId) continue;
    countByTopic.set(q.topicId, (countByTopic.get(q.topicId) ?? 0) + 1);
  }

  const eligible = topics.filter((t) => (countByTopic.get(t.id) ?? 0) > 0);
  if (eligible.length === 0) return null;

  // Prefer newest non-demo topic with >= 5 questions that isn't mastered yet
  const sorted = [...eligible].sort((a, b) => {
    const aHasFullArc = (countByTopic.get(a.id) ?? 0) >= 5 ? 1 : 0;
    const bHasFullArc = (countByTopic.get(b.id) ?? 0) >= 5 ? 1 : 0;
    if (aHasFullArc !== bHasFullArc) return bHasFullArc - aHasFullArc;

    const aDemo = a.documentId.startsWith('doc-demo-') ? 1 : 0;
    const bDemo = b.documentId.startsWith('doc-demo-') ? 1 : 0;
    if (aDemo !== bDemo) return aDemo - bDemo;

    const aUnmastered = a.masteryScore < 80 ? 1 : 0;
    const bUnmastered = b.masteryScore < 80 ? 1 : 0;
    if (aUnmastered !== bUnmastered) return bUnmastered - aUnmastered;

    const aTime = a.updatedAt ?? 0;
    const bTime = b.updatedAt ?? 0;
    if (aTime !== bTime) return bTime - aTime;

    return a.orderIndex - b.orderIndex;
  });

  return sorted[0] ?? null;
}

export function pickNextChapterTopic(
  topics: TopicRecord[],
  questions: QuestionRecord[],
  currentTopicId: string | null
): TopicRecord | null {
  if (!currentTopicId) return pickDefaultBlitzTopic(topics, questions);

  const countByTopic = new Map<string, number>();
  for (const q of questions) {
    if (q.parentQuestionId || !q.topicId) continue;
    countByTopic.set(q.topicId, (countByTopic.get(q.topicId) ?? 0) + 1);
  }

  const current = topics.find((t) => t.id === currentTopicId);
  if (!current) return pickDefaultBlitzTopic(topics, questions);

  const sameDoc = [...topics]
    .filter(
      (t) =>
        t.documentId === current.documentId &&
        (countByTopic.get(t.id) ?? 0) > 0
    )
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const curIdx = sameDoc.findIndex((t) => t.id === currentTopicId);
  if (curIdx >= 0 && curIdx + 1 < sameDoc.length) {
    return sameDoc[curIdx + 1];
  }

  const otherDocTopics = topics.filter(
    (t) =>
      t.documentId !== current.documentId && (countByTopic.get(t.id) ?? 0) > 0
  );
  if (otherDocTopics.length > 0) {
    return pickDefaultBlitzTopic(otherDocTopics, questions);
  }

  return null;
}

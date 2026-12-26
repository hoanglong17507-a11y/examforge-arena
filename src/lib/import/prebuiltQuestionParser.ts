import { db } from '@/lib/db/dexie';
import { scheduleBackgroundCloudSync } from '@/lib/cloud/syncEngine';
import {
  aiQuestionItemSchema,
  validateAndSanitizeAiQuestions,
  type AiQuestionItem,
} from '@/lib/ai/schemas';
import { sanitizeLatexInJson } from '@/lib/math/latexSanitizer';
import { createId } from '@/lib/utils/id';
import { normalizeConceptStage } from '@/lib/engine/conceptArcEngine';
import type {
  DocumentRecord,
  OptionId,
  QuestionType,
  TopicPriorityTag,
  TopicRecord,
} from '@/types/arena';

export interface PrebuiltTopicMeta {
  title: string;
  priorityTag?: TopicPriorityTag;
  summary?: string;
  keyFormulasLatex?: string[];
}

export interface PrebuiltParseError {
  index: number;
  line?: number;
  message: string;
}

export interface ParsedPrebuiltResult {
  format: 'json' | 'markdown';
  detectedTitle?: string;
  detectedSummary?: string;
  detectedTopics: string[];
  topicMetaByTitle?: Record<string, PrebuiltTopicMeta>;
  validItems: AiQuestionItem[];
  errors: PrebuiltParseError[];
}

export const SAMPLE_PREBUILT_DATA = {
  title: 'Bộ đề mẫu Vật Lý & Giải Tích (Chuẩn SI)',
  summary:
    'Bộ câu hỏi mẫu chuẩn ExamForge Arena gồm câu trắc nghiệm 1 đáp án, nhiều đáp án và điền số.',
  topics: [
    'Chương 1: Mạch điện xoay chiều RLC',
    'Chương 2: Đạo hàm & Tích phân hàm nhiều biến',
  ],
  questions: [
    {
      topicTitle: 'Chương 1: Mạch điện xoay chiều RLC',
      type: 'single_choice',
      difficulty: 2,
      isFeynmanCheck: false,
      trapCategory: 'Nhầm dấu góc lệch pha',
      stemLatex:
        'Cho mạch $R$-$L$-$C$ nối tiếp có $R = 30\\,\\Omega$, $Z_L = 80\\,\\Omega$, $Z_C = 40\\,\\Omega$. Tổng trở $Z$ và tính chất của mạch là:',
      intuitionHintLatex: 'Tính $Z = \\sqrt{R^2 + (Z_L - Z_C)^2}$ theo đơn vị SI ($\\Omega$).',
      options: [
        {
          id: 'A',
          contentLatex: '$Z = 50\\,\\Omega$, mạch có tính cảm kháng',
          trapDiagnosis: 'Chính xác: $Z_L > Z_C$ nên điện áp sớm pha hơn dòng điện.',
        },
        {
          id: 'B',
          contentLatex: '$Z = 50\\,\\Omega$, mạch có tính dung kháng',
          trapDiagnosis: 'Ngược dấu $Z_L - Z_C$: $80\\,\\Omega > 40\\,\\Omega$ nên mạch mang tính cảm kháng.',
        },
        {
          id: 'C',
          contentLatex: '$Z = 70\\,\\Omega$, mạch có tính cảm kháng',
          trapDiagnosis: 'Sai khi cộng thẳng $R + (Z_L - Z_C)$ thay vì lấy căn tổng bình phương.',
        },
        {
          id: 'D',
          contentLatex: '$Z = 150\\,\\Omega$, mạch cộng hưởng',
          trapDiagnosis: 'Cộng hưởng chỉ xảy ra khi $Z_L = Z_C$.',
        },
      ],
      correctOptionIds: ['A'],
      acceptedTexts: [],
      stepByStepSolutionLatex:
        'Ta có:\n$$Z = \\sqrt{R^2 + (Z_L - Z_C)^2} = \\sqrt{30^2 + (80 - 40)^2} = 50\\,\\Omega$$\nVì $Z_L > Z_C$ nên $\\varphi > 0$, mạch có tính cảm kháng.',
      socraticPrompts: ['Khi tăng tần số góc $\\omega$, hệ số công suất $\\cos\\varphi$ thay đổi thế nào?'],
      sourcePage: 12,
      sourceSection: '§1.3 Tổng trở phức mạch RLC',
    },
    {
      topicTitle: 'Chương 2: Đạo hàm & Tích phân hàm nhiều biến',
      type: 'multi_choice',
      difficulty: 2,
      isFeynmanCheck: true,
      trapCategory: 'Điều kiện tồn tại cực trị',
      stemLatex:
        'Cho hàm số $f(x, y)$ khả vi liên tục cấp 2 tại điểm dừng $M_0(x_0, y_0)$. Những phát biểu nào sau đây **ĐÚNG**?',
      intuitionHintLatex: 'Xét định thức ma trận Hessian $D = f_{xx} f_{yy} - (f_{xy})^2$.',
      options: [
        {
          id: 'A',
          contentLatex: 'Nếu $D > 0$ và $f_{xx}(M_0) > 0$ thì $M_0$ là điểm cực tiểu địa phương',
          trapDiagnosis: 'Đúng theo tiêu chuẩn Sylvester bậc 2.',
        },
        {
          id: 'B',
          contentLatex: 'Nếu $D < 0$ thì $M_0$ là điểm yên ngựa (không có cực trị)',
          trapDiagnosis: 'Đúng: hai trị riêng của Hessian trái dấu.',
        },
        {
          id: 'C',
          contentLatex: 'Nếu $D = 0$ thì $M_0$ chắc chắn là điểm cực đại',
          trapDiagnosis: 'Bẫy suy biến: khi $D = 0$, tiêu chuẩn bậc 2 chưa kết luận được.',
        },
        {
          id: 'D',
          contentLatex: 'Chỉ cần $f_x(M_0) = 0$ là đủ để $M_0$ là điểm dừng',
          trapDiagnosis: 'Thiếu điều kiện $f_y(M_0) = 0$.',
        },
      ],
      correctOptionIds: ['A', 'B'],
      acceptedTexts: [],
      stepByStepSolutionLatex:
        'Điểm dừng thỏa mãn $\\nabla f(M_0) = (f_x, f_y) = (0, 0)$. Với $D = f_{xx}f_{yy} - f_{xy}^2$: $D > 0, f_{xx} > 0$ cho cực tiểu; $D < 0$ cho điểm yên ngựa; $D = 0$ chưa kết luận được.',
      socraticPrompts: ['Cho ví dụ hàm có $D = 0$ tại $(0,0)$ nhưng là điểm cực tiểu?'],
      sourcePage: 28,
      sourceSection: '§2.4 Cực trị tự do',
    },
    {
      topicTitle: 'Chương 1: Mạch điện xoay chiều RLC',
      type: 'short_answer',
      difficulty: 1,
      isFeynmanCheck: false,
      trapCategory: 'Đơn vị SI & giá trị hiệu dụng',
      stemLatex:
        'Điện áp xoay chiều có biểu thức $u(t) = 220\\sqrt{2}\\cos(100\\pi t)\\,\\text{V}$. Giá trị hiệu dụng $U$ bằng bao nhiêu Vôn (chỉ ghi số)?',
      intuitionHintLatex: 'Liên hệ giữa biên độ $U_0$ và giá trị hiệu dụng $U = U_0 / \\sqrt{2}$.',
      options: [],
      correctOptionIds: [],
      numericValue: 220,
      tolerance: 0.5,
      unit: 'V',
      acceptedTexts: ['220', '220 V', '220V'],
      stepByStepSolutionLatex:
        'Giá trị hiệu dụng:\n$$U = \\frac{U_0}{\\sqrt{2}} = \\frac{220\\sqrt{2}}{\\sqrt{2}} = 220\\,\\text{V}$$',
      socraticPrompts: ['Nếu đo bằng vôn kế xoay chiều thì đồng hồ chỉ $U$ hay $U_0$?'],
      sourcePage: 5,
      sourceSection: '§1.1 Giá trị hiệu dụng',
    },
  ],
};

export const SAMPLE_PREBUILT_JSON = JSON.stringify(SAMPLE_PREBUILT_DATA, null, 2);

export const EXTERNAL_AI_PROMPT_TEMPLATE = `Bạn là Giảng viên Đại học & Chuyên gia Ra Đề Thi Cuối Kì.
Hãy đọc tài liệu tôi cung cấp và xuất ra DUY NHẤT một khối JSON (không kèm lời bình luận ngoài JSON) theo đúng cấu trúc sau để nhập trực tiếp vào ExamForge Arena:

{
  "title": "Tên bộ đề / môn học",
  "summary": "Tóm tắt ngắn phạm vi kiến thức",
  "questions": [
    {
      "topicTitle": "Tên chương / chủ đề",
      "type": "single_choice" | "multi_choice" | "short_answer" | "spot_the_error",
      "difficulty": 1 | 2 | 3,
      "isFeynmanCheck": false,
      "trapCategory": "Nhãn lỗi/bẫy ngắn gọn",
      "stemLatex": "Nội dung câu hỏi chuẩn SI, công thức bọc $...$ hoặc $$...$$",
      "intuitionHintLatex": "Gợi ý bản chất không lộ đáp án",
      "options": [
        { "id": "A", "contentLatex": "Phương án A", "trapDiagnosis": "Vì sao đúng hoặc bẫy sai gì" },
        { "id": "B", "contentLatex": "Phương án B", "trapDiagnosis": "Giải thích bẫy" },
        { "id": "C", "contentLatex": "Phương án C", "trapDiagnosis": "Giải thích bẫy" },
        { "id": "D", "contentLatex": "Phương án D", "trapDiagnosis": "Giải thích bẫy" }
      ],
      "correctOptionIds": ["A"],
      "numericValue": null,
      "tolerance": null,
      "unit": null,
      "acceptedTexts": [],
      "stepByStepSolutionLatex": "Lời giải từng bước bằng KaTeX chuẩn SI",
      "socraticPrompts": ["Câu hỏi đào sâu bản chất?"],
      "sourcePage": 1,
      "sourceSection": "Tên mục trong giáo trình",
      "conceptStage": "origin" | "formula" | "intuition" | "boundary" | "trap" | "application",
      "conceptTakeawayLatex": "1 dòng chốt bản chất cực ngắn (12-25 từ, KaTeX chuẩn SI)"
    }
  ]
}

QUY TẮC BẮT BUỘC:
1. Ưu tiên ~70% câu xoáy sâu bản chất/khái niệm/công thức/điều kiện biên/bẫy tự luận (origin→trap), ~30% cuối là bài vận dụng bản chất gọn đẹp (application) — tránh tính toán số lẻ dài dòng.
2. Mọi dấu gạch chéo ngược LaTeX trong JSON phải escape kép: \\\\frac, \\\\theta, \\\\sqrt, \\\\int, \\\\Omega.
3. Mọi đại lượng dùng chuẩn hệ SI (m, kg, s, N, J, rad, C, T, V, A, Ohm).
4. Với "short_answer": đặt options = [], correctOptionIds = [], điền numericValue (số) và acceptedTexts.`;

const OPTION_LETTERS: OptionId[] = ['A', 'B', 'C', 'D'];

function normalizePriorityTag(raw: unknown): TopicPriorityTag {
  if (raw === 'high_yield' || raw === 'trap_heavy' || raw === 'core') {
    return raw;
  }
  return 'core';
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = /^```(?:json|markdown|md|txt)?\s*\r?\n([\s\S]*?)\r?\n?```$/i.exec(
    trimmed
  );
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

function escapeInvalidJsonBackslashes(raw: string): string {
  return raw.replace(
    /\\(["\\/bfnrt]|u[0-9a-fA-F]{4})|\\/g,
    (match, validEscape: string | undefined) => (validEscape ? match : '\\\\')
  );
}

function getLineFromJsonOffset(text: string, errMessage: string): number | undefined {
  const posMatch = /position\s+(\d+)/i.exec(errMessage);
  if (posMatch) {
    const pos = Number(posMatch[1]);
    if (Number.isFinite(pos) && pos >= 0) {
      return text.slice(0, pos).split('\n').length;
    }
  }
  const lineMatch = /line\s+(\d+)/i.exec(errMessage);
  if (lineMatch) {
    const line = Number(lineMatch[1]);
    return Number.isFinite(line) ? line : undefined;
  }
  return undefined;
}

function sanitizeParsedStringsDeep(val: unknown): unknown {
  if (typeof val === 'string') {
    return sanitizeLatexInJson(val);
  }
  if (Array.isArray(val)) {
    return val.map(sanitizeParsedStringsDeep);
  }
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = sanitizeParsedStringsDeep(v);
    }
    return out;
  }
  return val;
}

function normalizeCandidateQuestion(
  raw: Record<string, unknown>,
  fallbackTopic = 'Chủ đề nhập sẵn'
): Record<string, unknown> {
  const rawType = typeof raw.type === 'string' ? raw.type.trim() : '';
  const rawOptions = Array.isArray(raw.options) ? raw.options : [];
  const rawCorrect = Array.isArray(raw.correctOptionIds)
    ? raw.correctOptionIds
        .map((c) => String(c).trim().toUpperCase())
        .filter((c): c is OptionId =>
          OPTION_LETTERS.includes(c as OptionId)
        )
    : [];

  let inferredType: QuestionType = 'single_choice';
  if (
    rawType === 'single_choice' ||
    rawType === 'multi_choice' ||
    rawType === 'short_answer' ||
    rawType === 'spot_the_error'
  ) {
    inferredType = rawType;
  } else if (rawOptions.length === 0) {
    inferredType = 'short_answer';
  } else if (rawCorrect.length >= 2) {
    inferredType = 'multi_choice';
  }

  const normalizedOptions =
    inferredType === 'short_answer'
      ? []
      : rawOptions.map((opt, idx) => {
          const obj =
            typeof opt === 'string'
              ? { contentLatex: opt }
              : ((opt ?? {}) as Record<string, unknown>);
          const idRaw = String(obj.id ?? OPTION_LETTERS[idx] ?? 'A')
            .trim()
            .toUpperCase();
          const id = OPTION_LETTERS.includes(idRaw as OptionId)
            ? (idRaw as OptionId)
            : OPTION_LETTERS[idx] ?? 'A';
          const contentLatex = String(
            obj.contentLatex ?? obj.content ?? obj.text ?? ''
          ).trim();
          const trapDiagnosis = String(
            obj.trapDiagnosis ?? obj.explanation ?? 'Đối chiếu lại với lời giải chi tiết.'
          ).trim();
          return { id, contentLatex, trapDiagnosis };
        });

  const numericRaw = raw.numericValue;
  const numericValue =
    typeof numericRaw === 'number' && Number.isFinite(numericRaw)
      ? numericRaw
      : typeof numericRaw === 'string' &&
          numericRaw.trim() !== '' &&
          Number.isFinite(Number(numericRaw))
        ? Number(numericRaw)
        : null;

  const acceptedTexts = Array.isArray(raw.acceptedTexts)
    ? raw.acceptedTexts.map((t) => String(t).trim()).filter(Boolean)
    : typeof raw.acceptedTexts === 'string' && raw.acceptedTexts.trim()
      ? [raw.acceptedTexts.trim()]
      : [];

  const diffRaw = Number(raw.difficulty);
  const difficulty =
    diffRaw === 1 || diffRaw === 2 || diffRaw === 3 ? diffRaw : 2;

  const pageRaw = Number(raw.sourcePage);
  const sourcePage =
    Number.isInteger(pageRaw) && pageRaw > 0 ? pageRaw : null;

  return {
    topicTitle:
      String(raw.topicTitle ?? raw.topic ?? raw.chapter ?? fallbackTopic).trim() ||
      fallbackTopic,
    type: inferredType,
    difficulty,
    isFeynmanCheck: Boolean(raw.isFeynmanCheck),
    trapCategory:
      String(raw.trapCategory ?? 'Kiến thức trọng tâm').trim() ||
      'Kiến thức trọng tâm',
    stemLatex: String(raw.stemLatex ?? raw.stem ?? raw.question ?? '').trim(),
    intuitionHintLatex: String(
      raw.intuitionHintLatex ?? raw.hint ?? ''
    ).trim(),
    options: normalizedOptions,
    correctOptionIds:
      inferredType === 'short_answer' ? [] : rawCorrect,
    numericValue,
    tolerance:
      typeof raw.tolerance === 'number' && Number.isFinite(raw.tolerance)
        ? raw.tolerance
        : null,
    unit:
      typeof raw.unit === 'string' && raw.unit.trim() ? raw.unit.trim() : null,
    acceptedTexts,
    stepByStepSolutionLatex:
      String(
        raw.stepByStepSolutionLatex ??
          raw.solution ??
          raw.explanation ??
          'Xem lại đáp án đúng đã đánh dấu.'
      ).trim() || 'Xem lại đáp án đúng đã đánh dấu.',
    socraticPrompts: Array.isArray(raw.socraticPrompts)
      ? raw.socraticPrompts.map((s) => String(s).trim()).filter(Boolean)
      : [],
    sourcePage,
    sourceSection:
      typeof raw.sourceSection === 'string' && raw.sourceSection.trim()
        ? raw.sourceSection.trim()
        : null,
    conceptStage: normalizeConceptStage(raw.conceptStage) ?? null,
    conceptTakeawayLatex:
      typeof raw.conceptTakeawayLatex === 'string' &&
      raw.conceptTakeawayLatex.trim()
        ? raw.conceptTakeawayLatex.trim()
        : null,
  };
}

function parseJsonPayload(cleaned: string): ParsedPrebuiltResult {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch (err1) {
    try {
      parsedJson = JSON.parse(escapeInvalidJsonBackslashes(cleaned));
    } catch (err2) {
      const msg =
        err2 instanceof Error
          ? err2.message
          : err1 instanceof Error
            ? err1.message
            : 'JSON không hợp lệ.';
      return {
        format: 'json',
        detectedTopics: [],
        validItems: [],
        errors: [
          {
            index: 0,
            line: getLineFromJsonOffset(cleaned, msg),
            message: `Lỗi cú pháp JSON: ${msg}`,
          },
        ],
      };
    }
  }

  const sanitizedRoot = sanitizeParsedStringsDeep(parsedJson);
  let detectedTitle: string | undefined;
  let detectedSummary: string | undefined;
  let rawQuestions: unknown[] = [];
  const topicMetaByTitle: Record<string, PrebuiltTopicMeta> = {};
  const topicSet = new Set<string>();

  if (Array.isArray(sanitizedRoot)) {
    rawQuestions = sanitizedRoot;
  } else if (sanitizedRoot && typeof sanitizedRoot === 'object') {
    const obj = sanitizedRoot as Record<string, unknown>;
    if (typeof obj.title === 'string' && obj.title.trim()) {
      detectedTitle = obj.title.trim();
    } else if (typeof obj.documentTitle === 'string' && obj.documentTitle.trim()) {
      detectedTitle = obj.documentTitle.trim();
    }
    if (typeof obj.summary === 'string' && obj.summary.trim()) {
      detectedSummary = obj.summary.trim();
    }
    if (Array.isArray(obj.topics)) {
      for (const rawTopic of obj.topics) {
        if (typeof rawTopic === 'string' && rawTopic.trim()) {
          topicSet.add(rawTopic.trim());
        } else if (
          rawTopic &&
          typeof rawTopic === 'object' &&
          !Array.isArray(rawTopic)
        ) {
          const tObj = rawTopic as Record<string, unknown>;
          const title = typeof tObj.title === 'string' ? tObj.title.trim() : '';
          if (!title) continue;
          topicSet.add(title);
          const keyFormulasLatex = Array.isArray(tObj.keyFormulasLatex)
            ? tObj.keyFormulasLatex
                .map((f) => String(f).trim())
                .filter(Boolean)
            : [];
          const summary =
            typeof tObj.summary === 'string' && tObj.summary.trim()
              ? tObj.summary.trim()
              : undefined;
          topicMetaByTitle[title.toLowerCase()] = {
            title,
            priorityTag: normalizePriorityTag(tObj.priorityTag),
            summary,
            keyFormulasLatex:
              keyFormulasLatex.length > 0 ? keyFormulasLatex : undefined,
          };
        }
      }
    }
    if (Array.isArray(obj.questions)) {
      rawQuestions = obj.questions;
    } else if (Array.isArray(obj.items)) {
      rawQuestions = obj.items;
    } else {
      return {
        format: 'json',
        detectedTitle,
        detectedSummary,
        detectedTopics: [],
        validItems: [],
        errors: [
          {
            index: 0,
            message:
              'JSON phải là một mảng câu hỏi `[...]` hoặc object có trường `"questions": [...]`.',
          },
        ],
      };
    }
  } else {
    return {
      format: 'json',
      detectedTopics: [],
      validItems: [],
      errors: [
        {
          index: 0,
          message: 'Dữ liệu JSON phải là một mảng hoặc object hợp lệ.',
        },
      ],
    };
  }

  const validItems: AiQuestionItem[] = [];
  const errors: PrebuiltParseError[] = [];

  for (let i = 0; i < rawQuestions.length; i += 1) {
    const item = rawQuestions[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push({
        index: i + 1,
        message: `Câu #${i + 1}: Phần tử không phải JSON object hợp lệ.`,
      });
      continue;
    }
    const normalized = normalizeCandidateQuestion(
      item as Record<string, unknown>,
      detectedTitle ?? 'Chủ đề nhập sẵn'
    );
    const validated = aiQuestionItemSchema.safeParse(normalized);
    if (!validated.success) {
      errors.push({
        index: i + 1,
        message: `Câu #${i + 1}: ${validated.error.issues
          .map((iss) => iss.message)
          .join('; ')}`,
      });
      continue;
    }
    validItems.push(validated.data);
    topicSet.add(validated.data.topicTitle);
  }

  return {
    format: 'json',
    detectedTitle,
    detectedSummary,
    detectedTopics: Array.from(topicSet),
    topicMetaByTitle:
      Object.keys(topicMetaByTitle).length > 0 ? topicMetaByTitle : undefined,
    validItems,
    errors,
  };
}

function parseMarkdownPayload(cleaned: string): ParsedPrebuiltResult {
  const lines = cleaned.split(/\r?\n/);
  let detectedTitle: string | undefined;
  let currentTopic = 'Chủ đề Markdown';

  interface DraftMdQuestion {
    startLine: number;
    topicTitle: string;
    stemLines: string[];
    options: Array<{ id: OptionId; contentLatex: string; trapDiagnosis: string }>;
    correctOptionIds: OptionId[];
    shortAnswerRaw?: string;
    difficulty: number;
    typeHint?: string;
    hint?: string;
    solutionLines: string[];
    sourcePage?: number;
    activeSection: 'stem' | 'option' | 'solution' | 'hint';
  }

  const drafts: DraftMdQuestion[] = [];
  let current: DraftMdQuestion | null = null;

  const flushCurrent = () => {
    if (current) {
      drafts.push(current);
      current = null;
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const lineNum = i + 1;
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!current && !detectedTitle && /^#\s+([^#].+)$/.test(line)) {
      detectedTitle = line.replace(/^#\s+/, '').trim();
      continue;
    }

    const questionStartMatch =
      /^(?:#{2,3}\s*)?(?:\*\*)?(?:Câu|Bài|Question|Q)\s*\d+\s*[:.)-]?\s*(?:\*\*)?(.*)$/i.exec(
        line
      );
    if (questionStartMatch) {
      flushCurrent();
      const inlineStem = questionStartMatch[1]?.replace(/^\*\*\s*/, '').trim();
      current = {
        startLine: lineNum,
        topicTitle: currentTopic,
        stemLines: inlineStem ? [inlineStem] : [],
        options: [],
        correctOptionIds: [],
        difficulty: 2,
        solutionLines: [],
        activeSection: 'stem',
      };
      continue;
    }

    if (/^##\s+([^#].+)$/.test(line)) {
      flushCurrent();
      currentTopic = line.replace(/^##\s+/, '').trim();
      continue;
    }

    if (!current) continue;
    if (!line) {
      if (current.activeSection === 'stem' && current.stemLines.length > 0) {
        current.stemLines.push('');
      } else if (
        current.activeSection === 'solution' &&
        current.solutionLines.length > 0
      ) {
        current.solutionLines.push('');
      }
      continue;
    }

    const chapterMeta = /^(?:-\s*)?(?:\*\*)?(?:Chương|Chủ đề|Topic)\s*:\s*(?:\*\*)?(.+)$/i.exec(line);
    if (chapterMeta) {
      current.topicTitle = chapterMeta[1].trim();
      continue;
    }

    const diffMeta = /^(?:-\s*)?(?:\*\*)?(?:Độ khó|Difficulty)\s*:\s*(?:\*\*)?(\d)/i.exec(line);
    if (diffMeta) {
      current.difficulty = Number(diffMeta[1]);
      continue;
    }

    const typeMeta = /^(?:-\s*)?(?:\*\*)?(?:Loại|Type)\s*:\s*(?:\*\*)?(\S+)/i.exec(line);
    if (typeMeta) {
      current.typeHint = typeMeta[1].trim();
      continue;
    }

    const pageMeta = /^(?:-\s*)?(?:\*\*)?(?:Trang|SourcePage)\s*:\s*(?:\*\*)?(\d+)/i.exec(line);
    if (pageMeta) {
      current.sourcePage = Number(pageMeta[1]);
      continue;
    }

    const ansMeta =
      /^(?:-\s*)?(?:\*\*)?(?:Đáp án(?:\s*đúng)?|Answer)\s*:\s*(?:\*\*)?(.+)$/i.exec(
        line
      );
    if (ansMeta) {
      const ansText = ansMeta[1].trim();
      const upperLetters = ansText
        .toUpperCase()
        .split(/[\s,;+/]+/)
        .filter((tok): tok is OptionId =>
          OPTION_LETTERS.includes(tok as OptionId)
        );
      if (upperLetters.length > 0 && /^[A-D\s,;+/]+$/i.test(ansText)) {
        current.correctOptionIds = Array.from(new Set(upperLetters));
      } else if (/^[A-D]{2,4}$/i.test(ansText)) {
        current.correctOptionIds = Array.from(
          new Set(ansText.toUpperCase().split('') as OptionId[])
        );
      } else {
        current.shortAnswerRaw = ansText;
      }
      continue;
    }

    const hintMeta = /^(?:-\s*)?(?:\*\*)?(?:Gợi ý|Hint)\s*:\s*(?:\*\*)?(.+)$/i.exec(line);
    if (hintMeta) {
      current.hint = hintMeta[1].trim();
      current.activeSection = 'hint';
      continue;
    }

    const solMeta =
      /^(?:-\s*)?(?:\*\*)?(?:Giải thích|Lời giải|Solution)\s*:\s*(?:\*\*)?(.*)$/i.exec(
        line
      );
    if (solMeta) {
      current.activeSection = 'solution';
      if (solMeta[1]?.trim()) current.solutionLines.push(solMeta[1].trim());
      continue;
    }

    const optMatch = /^(?:-\s*)?(?:\*\*)?([A-D])[.)]\s*(?:\*\*)?(.+)$/i.exec(
      line
    );
    if (optMatch) {
      const letter = optMatch[1].toUpperCase() as OptionId;
      current.options.push({
        id: letter,
        contentLatex: optMatch[2].trim(),
        trapDiagnosis: 'Đối chiếu với lời giải chi tiết.',
      });
      current.activeSection = 'option';
      continue;
    }

    if (current.activeSection === 'solution') {
      current.solutionLines.push(rawLine);
    } else if (
      current.activeSection === 'option' &&
      current.options.length > 0
    ) {
      const lastOpt = current.options[current.options.length - 1];
      lastOpt.contentLatex = `${lastOpt.contentLatex} ${line}`.trim();
    } else if (current.activeSection === 'hint') {
      current.hint = `${current.hint ?? ''} ${line}`.trim();
    } else {
      current.stemLines.push(rawLine);
    }
  }
  flushCurrent();

  if (drafts.length === 0) {
    return {
      format: 'markdown',
      detectedTitle,
      detectedTopics: [],
      validItems: [],
      errors: [
        {
          index: 0,
          line: 1,
          message:
            'Không nhận diện được câu hỏi nào. Hãy bắt đầu mỗi câu bằng `### Câu 1:` hoặc `**Câu 1:**` (hoặc dán JSON chuẩn).',
        },
      ],
    };
  }

  const validItems: AiQuestionItem[] = [];
  const errors: PrebuiltParseError[] = [];
  const topicSet = new Set<string>();

  for (let i = 0; i < drafts.length; i += 1) {
    const d = drafts[i];
    const stem = sanitizeLatexInJson(d.stemLines.join('\n').trim());
    const solution = sanitizeLatexInJson(
      d.solutionLines.join('\n').trim() || 'Xem đáp án đúng đã đánh dấu.'
    );
    const options = d.options.map((o) => ({
      id: o.id,
      contentLatex: sanitizeLatexInJson(o.contentLatex),
      trapDiagnosis: o.trapDiagnosis,
    }));

    const rawNumToken =
      d.shortAnswerRaw !== undefined
        ? d.shortAnswerRaw.replace(/[^\deE.+\-]/g, '')
        : '';
    const numericCandidate =
      rawNumToken.length > 0 ? Number(rawNumToken) : NaN;

    const normalized = normalizeCandidateQuestion(
      {
        topicTitle: d.topicTitle,
        type: d.typeHint,
        difficulty: d.difficulty,
        stemLatex: stem,
        intuitionHintLatex: sanitizeLatexInJson(d.hint ?? ''),
        options,
        correctOptionIds: d.correctOptionIds,
        numericValue:
          d.options.length === 0 && Number.isFinite(numericCandidate)
            ? numericCandidate
            : null,
        acceptedTexts:
          d.options.length === 0 && d.shortAnswerRaw ? [d.shortAnswerRaw] : [],
        stepByStepSolutionLatex: solution,
        sourcePage: d.sourcePage ?? null,
      },
      d.topicTitle
    );

    const validated = aiQuestionItemSchema.safeParse(normalized);
    if (!validated.success) {
      errors.push({
        index: i + 1,
        line: d.startLine,
        message: `Câu #${i + 1} (dòng ${d.startLine}): ${validated.error.issues
          .map((iss) => iss.message)
          .join('; ')}`,
      });
      continue;
    }

    validItems.push(validated.data);
    topicSet.add(validated.data.topicTitle);
  }

  return {
    format: 'markdown',
    detectedTitle,
    detectedTopics: Array.from(topicSet),
    validItems,
    errors,
  };
}

export function parsePrebuiltQuestionsInput(
  rawText: string
): ParsedPrebuiltResult {
  const cleaned = stripCodeFences(rawText);
  if (!cleaned) {
    return {
      format: 'json',
      detectedTopics: [],
      validItems: [],
      errors: [{ index: 0, message: 'Chưa có nội dung đầu vào để kiểm tra.' }],
    };
  }

  if (cleaned.startsWith('{') || cleaned.startsWith('[')) {
    return parseJsonPayload(cleaned);
  }

  return parseMarkdownPayload(cleaned);
}

export async function saveImportedQuestionSet(params: {
  parsed: ParsedPrebuiltResult;
  targetMode: 'new' | 'existing';
  newDocumentTitle?: string;
  courseId?: string;
  existingDocumentId?: string;
  existingTopicId?: string; // '' hoặc undefined => tự tạo chương theo file trong doc đã chọn
}): Promise<{
  documentId: string;
  topicCount: number;
  questionCount: number;
  topicIds: string[];
}> {
  const {
    parsed,
    targetMode,
    newDocumentTitle,
    courseId,
    existingDocumentId,
    existingTopicId,
  } = params;

  if (parsed.validItems.length === 0) {
    throw new Error('Không có câu hỏi hợp lệ để lưu.');
  }

  const now = Date.now();
  let finalDocId = '';
  let createdTopicCount = 0;
  let savedQuestionCount = 0;
  let resolvedTopicIds: string[] = [];

  await db.transaction(
    'rw',
    [db.documents, db.topics, db.questions],
    async () => {
      const topicMapByTitle = new Map<string, string>();
      const newTopics: TopicRecord[] = [];

      if (targetMode === 'existing' && existingDocumentId) {
        finalDocId = existingDocumentId;
        const existingTopics = await db.topics
          .where('documentId')
          .equals(existingDocumentId)
          .sortBy('orderIndex');

        if (existingTopicId) {
          for (const item of parsed.validItems) {
            topicMapByTitle.set(
              item.topicTitle.trim().toLowerCase(),
              existingTopicId
            );
          }
        } else {
          for (const t of existingTopics) {
            topicMapByTitle.set(t.title.trim().toLowerCase(), t.id);
          }
          let nextIdx = existingTopics.length;
          for (const title of parsed.detectedTopics) {
            const key = title.trim().toLowerCase();
            if (!topicMapByTitle.has(key)) {
              const tId = createId('topic');
              const meta = parsed.topicMetaByTitle?.[key];
              topicMapByTitle.set(key, tId);
              newTopics.push({
                id: tId,
                documentId: finalDocId,
                title,
                orderIndex: nextIdx,
                priorityTag: meta?.priorityTag ?? 'core',
                keyFormulasLatex: meta?.keyFormulasLatex ?? [],
                summary:
                  meta?.summary ??
                  `Chương nhập sẵn từ bộ câu hỏi (${parsed.format.toUpperCase()}).`,
                masteryScore: 0,
                totalAttempts: 0,
                avgResponseMs: 0,
                updatedAt: now,
              });
              nextIdx += 1;
            }
          }
        }

        if (newTopics.length > 0) {
          await db.topics.bulkPut(newTopics);
          createdTopicCount = newTopics.length;
        }
        await db.documents.update(finalDocId, { updatedAt: now });
      } else {
        finalDocId = createId('doc');
        const resolvedTitle =
          newDocumentTitle?.trim() ||
          parsed.detectedTitle ||
          `Bộ đề nhập sẵn (${new Date(now).toLocaleDateString('vi-VN')})`;

        const docRecord: DocumentRecord = {
          id: finalDocId,
          title: resolvedTitle,
          fileName: `${resolvedTitle}.${parsed.format === 'json' ? 'json' : 'md'}`,
          fileType: parsed.format === 'json' ? 'text' : 'markdown',
          mimeType:
            parsed.format === 'json' ? 'application/json' : 'text/markdown',
          fileSizeBytes: 0,
          pageCount: 1,
          status: 'ready',
          processedChunks: 1,
          totalChunks: 1,
          summary:
            parsed.detectedSummary ||
            `Bộ câu hỏi nhập trực tiếp (0 Token AI) gồm ${parsed.validItems.length} câu.`,
          courseId: courseId || undefined,
          cloudFileStatus: 'local',
          updatedAt: now,
          createdAt: now,
        };

        const topicNames =
          parsed.detectedTopics.length > 0
            ? parsed.detectedTopics
            : ['Chủ đề nhập sẵn'];

        topicNames.forEach((title, idx) => {
          const tId = createId('topic');
          const key = title.trim().toLowerCase();
          const meta = parsed.topicMetaByTitle?.[key];
          topicMapByTitle.set(key, tId);
          newTopics.push({
            id: tId,
            documentId: finalDocId,
            title,
            orderIndex: idx,
            priorityTag: meta?.priorityTag ?? 'core',
            keyFormulasLatex: meta?.keyFormulasLatex ?? [],
            summary:
              meta?.summary ??
              `Chương nhập trực tiếp gồm câu hỏi chọn lọc.`,
            masteryScore: 0,
            totalAttempts: 0,
            avgResponseMs: 0,
            updatedAt: now,
          });
        });

        await db.documents.put(docRecord);
        await db.topics.bulkPut(newTopics);
        createdTopicCount = newTopics.length;
      }

      const fallbackTopicId =
        existingTopicId ||
        newTopics[0]?.id ||
        Array.from(topicMapByTitle.values())[0] ||
        '';

      const { validQuestions } = validateAndSanitizeAiQuestions(
        parsed.validItems,
        {
          documentId: finalDocId,
          topicMapByTitle,
          fallbackTopicId,
        }
      );

      if (validQuestions.length > 0) {
        await db.questions.bulkPut(validQuestions);
        savedQuestionCount = validQuestions.length;
      }

      resolvedTopicIds = Array.from(new Set(topicMapByTitle.values()));
    }
  );

  scheduleBackgroundCloudSync();

  return {
    documentId: finalDocId,
    topicCount: createdTopicCount,
    questionCount: savedQuestionCount,
    topicIds: resolvedTopicIds,
  };
}

/**
 * Updates an existing imported document IN PLACE:
 * - Preserves existing topic IDs, masteryScore, totalAttempts, avgResponseMs
 * - Preserves manually edited questions (`manuallyEdited === true`) and redemption variants (`parentQuestionId`)
 * - Replaces non-edited questions cleanly so zero duplicate documents are created.
 */
export async function upsertPrebuiltDocumentInPlace(params: {
  documentId: string;
  parsed: ParsedPrebuiltResult;
}): Promise<{
  documentId: string;
  topicCount: number;
  questionCount: number;
  preservedEditedCount: number;
  topicIds: string[];
}> {
  const { documentId, parsed } = params;
  if (parsed.validItems.length === 0) {
    throw new Error('Không có câu hỏi hợp lệ để cập nhật.');
  }

  const now = Date.now();
  let updatedTopicCount = 0;
  let savedQuestionCount = 0;
  let preservedEditedCount = 0;
  let resolvedTopicIds: string[] = [];

  await db.transaction(
    'rw',
    [db.documents, db.topics, db.questions],
    async () => {
      const existingDoc = await db.documents.get(documentId);
      if (!existingDoc) {
        throw new Error('Không tìm thấy bộ đề cũ trong kho để cập nhật.');
      }

      const existingTopics = await db.topics
        .where('documentId')
        .equals(documentId)
        .sortBy('orderIndex');
      const existingByKey = new Map<string, TopicRecord>();
      for (const t of existingTopics) {
        existingByKey.set(t.title.trim().toLowerCase(), t);
      }

      const topicMapByTitle = new Map<string, string>();
      const topicsToPut: TopicRecord[] = [];
      let nextIdx = existingTopics.length;

      parsed.detectedTopics.forEach((title, idx) => {
        const key = title.trim().toLowerCase();
        const meta = parsed.topicMetaByTitle?.[key];
        const existing = existingByKey.get(key);
        if (existing) {
          topicMapByTitle.set(key, existing.id);
          topicsToPut.push({
            ...existing,
            title,
            orderIndex: idx,
            priorityTag: meta?.priorityTag ?? existing.priorityTag,
            keyFormulasLatex:
              meta?.keyFormulasLatex ?? existing.keyFormulasLatex,
            summary: meta?.summary ?? existing.summary,
            updatedAt: now,
          });
        } else {
          const tId = createId('topic');
          topicMapByTitle.set(key, tId);
          topicsToPut.push({
            id: tId,
            documentId,
            title,
            orderIndex: nextIdx,
            priorityTag: meta?.priorityTag ?? 'core',
            keyFormulasLatex: meta?.keyFormulasLatex ?? [],
            summary: meta?.summary ?? 'Chương nhập trực tiếp gồm câu hỏi chọn lọc.',
            masteryScore: 0,
            totalAttempts: 0,
            avgResponseMs: 0,
            updatedAt: now,
          });
          nextIdx += 1;
        }
      });

      if (topicsToPut.length > 0) {
        await db.topics.bulkPut(topicsToPut);
        updatedTopicCount = topicsToPut.length;
      }

      const existingQuestions = await db.questions
        .where('documentId')
        .equals(documentId)
        .toArray();
      const preservedIds = new Set<string>();
      const deletableIds: string[] = [];
      for (const q of existingQuestions) {
        if (q.manuallyEdited || q.parentQuestionId) {
          preservedIds.add(q.id);
          if (q.manuallyEdited) preservedEditedCount += 1;
        } else {
          deletableIds.push(q.id);
        }
      }

      const fallbackTopicId =
        topicsToPut[0]?.id ??
        existingTopics[0]?.id ??
        Array.from(topicMapByTitle.values())[0] ??
        '';

      const { validQuestions } = validateAndSanitizeAiQuestions(
        parsed.validItems,
        {
          documentId,
          topicMapByTitle,
          fallbackTopicId,
        }
      );

      if (deletableIds.length > 0) {
        await db.questions.bulkDelete(deletableIds);
      }
      if (validQuestions.length > 0) {
        await db.questions.bulkPut(validQuestions);
        savedQuestionCount = validQuestions.length;
      }

      await db.documents.update(documentId, {
        summary: parsed.detectedSummary ?? existingDoc.summary,
        updatedAt: now,
      });

      resolvedTopicIds = Array.from(new Set(topicMapByTitle.values()));
    }
  );

  scheduleBackgroundCloudSync();

  return {
    documentId,
    topicCount: updatedTopicCount,
    questionCount: savedQuestionCount,
    preservedEditedCount,
    topicIds: resolvedTopicIds,
  };
}

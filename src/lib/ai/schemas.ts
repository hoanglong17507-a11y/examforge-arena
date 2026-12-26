import { Type, type Schema } from '@google/genai';
import { z } from 'zod';
import { sanitizeLatexInJson } from '@/lib/math/latexSanitizer';
import { createId } from '@/lib/utils/id';
import type {
  ConceptStage,
  DifficultyTier,
  OptionId,
  QuestionRecord,
  TopicPriorityTag,
} from '@/types/arena';

// ============================================================================
// 1. Gemini Structured Output responseSchema (OpenAPI subset compatible)
// ============================================================================

export const topicExtractionResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    documentSummary: {
      type: Type.STRING,
      description: 'Tóm tắt ngắn gọn nội dung học thuật của tài liệu bằng tiếng Việt.',
    },
    topics: {
      type: Type.ARRAY,
      description: 'Danh sách các chương/chủ đề bóc tách được theo đúng trình tự.',
      items: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'Tên chương/chủ đề rõ ràng (VD: Chương 1: Định luật Gauss).',
          },
          priorityTag: {
            type: Type.STRING,
            enum: ['core', 'high_yield', 'trap_heavy'],
            description:
              'core = Cốt lõi, high_yield = Hay ra thi, trap_heavy = Bẫy dễ sai.',
          },
          keyFormulasLatex: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              'Các công thức LaTeX nền tảng của chương (chuẩn SI, không bọc $).',
          },
          summary: {
            type: Type.STRING,
            description: 'Tóm tắt trọng tâm cần nhớ của chương.',
          },
        },
        required: ['title', 'priorityTag', 'keyFormulasLatex', 'summary'],
      },
    },
  },
  required: ['documentSummary', 'topics'],
};

const questionItemResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    topicTitle: {
      type: Type.STRING,
      description: 'Tên chương/chủ đề khớp với danh sách topics.',
    },
    type: {
      type: Type.STRING,
      enum: ['single_choice', 'multi_choice', 'short_answer', 'spot_the_error'],
    },
    difficulty: {
      type: Type.INTEGER,
      description: '1 = Bản chất, 2 = Giải nhanh, 3 = Bẫy đề thi cuối kì.',
    },
    isFeynmanCheck: {
      type: Type.BOOLEAN,
      description:
        'true nếu là câu hỏi định tính kiểm tra trực giác ("nếu X tăng gấp đôi thì...").',
    },
    trapCategory: {
      type: Type.STRING,
      description:
        'Phân loại bẫy (VD: Ngược dấu, Điều kiện biên, Quên hệ số, Sai đơn vị SI).',
    },
    stemLatex: {
      type: Type.STRING,
      description: 'Đề bài Markdown + KaTeX ($...$ hoặc $$...$$), dùng chuẩn đơn vị SI.',
    },
    intuitionHintLatex: {
      type: Type.STRING,
      description: 'Gợi ý bản chất không làm lộ đáp án.',
    },
    options: {
      type: Type.ARRAY,
      description:
        'Đúng 4 phần tử A,B,C,D cho single_choice/multi_choice/spot_the_error (với spot_the_error là Bước 1..4). Mảng rỗng [] nếu là short_answer.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, enum: ['A', 'B', 'C', 'D'] },
          contentLatex: { type: Type.STRING },
          trapDiagnosis: {
            type: Type.STRING,
            description:
              'Giải thích chính xác vì sao phương án này sai (hoặc đúng nếu là đáp án đúng).',
          },
        },
        required: ['id', 'contentLatex', 'trapDiagnosis'],
      },
    },
    correctOptionIds: {
      type: Type.ARRAY,
      items: { type: Type.STRING, enum: ['A', 'B', 'C', 'D'] },
      description:
        '1 phần tử cho single_choice/spot_the_error; >=2 cho multi_choice; [] cho short_answer.',
    },
    numericValue: { type: Type.NUMBER, nullable: true },
    tolerance: { type: Type.NUMBER, nullable: true },
    unit: { type: Type.STRING, nullable: true },
    acceptedTexts: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    stepByStepSolutionLatex: {
      type: Type.STRING,
      description: 'Lời giải bản chất từng bước bằng KaTeX + mẹo kiểm tra nhanh.',
    },
    socraticPrompts: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3 câu hỏi gợi mở 1-Click cho gia sư Socratic.',
    },
    sourcePage: {
      type: Type.INTEGER,
      nullable: true,
      description: 'Số trang tài liệu gốc (1-based) chứa nội dung câu hỏi này.',
    },
    sourceSection: {
      type: Type.STRING,
      nullable: true,
      description: 'Tên mục / định lý cụ thể trong giáo trình (VD: §3.2 Định lý Green).',
    },
    conceptStage: {
      type: Type.STRING,
      nullable: true,
      enum: ['origin', 'formula', 'intuition', 'boundary', 'trap', 'application'],
      description:
        'Giai đoạn trong chuỗi bản chất chương: origin (Gốc rễ), formula (Công thức), intuition (Trực giác), boundary (Giới hạn), trap (Bẫy), application (Vận dụng bản chất).',
    },
    conceptTakeawayLatex: {
      type: Type.STRING,
      nullable: true,
      description:
        'Đúng 1 dòng chốt bản chất ngắn gọn (12-25 từ, KaTeX chuẩn SI) giúp nhớ ngay ý nghĩa sau khi trả lời.',
    },
  },
  required: [
    'topicTitle',
    'type',
    'difficulty',
    'isFeynmanCheck',
    'trapCategory',
    'stemLatex',
    'intuitionHintLatex',
    'options',
    'correctOptionIds',
    'acceptedTexts',
    'stepByStepSolutionLatex',
    'socraticPrompts',
  ],
};

export const questionBatchResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: questionItemResponseSchema,
    },
  },
  required: ['questions'],
};

export const redemptionQuestionResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    question: questionItemResponseSchema,
  },
  required: ['question'],
};

// ============================================================================
// 2. Strict Zod Validation Schemas + SuperRefine
// ============================================================================

export const aiExtractedTopicSchema = z.object({
  title: z.string().trim().min(2),
  priorityTag: z.enum(['core', 'high_yield', 'trap_heavy']),
  keyFormulasLatex: z.array(z.string()).default([]),
  summary: z.string().trim().min(1),
});

export const aiTopicExtractionOutputSchema = z.object({
  documentSummary: z.string().trim().default(''),
  topics: z.array(aiExtractedTopicSchema).min(1),
});

const optionIdSchema = z.enum(['A', 'B', 'C', 'D']);

export const aiQuestionItemSchema = z
  .object({
    topicTitle: z.string().trim().min(1),
    type: z.enum([
      'single_choice',
      'multi_choice',
      'short_answer',
      'spot_the_error',
    ]),
    difficulty: z.number().int().min(1).max(3),
    isFeynmanCheck: z.boolean(),
    trapCategory: z.string().trim().min(1),
    stemLatex: z.string().trim().min(5),
    intuitionHintLatex: z.string().trim().default(''),
    options: z
      .array(
        z.object({
          id: optionIdSchema,
          contentLatex: z.string().trim().min(1),
          trapDiagnosis: z.string().trim().min(1),
        })
      )
      .default([]),
    correctOptionIds: z.array(optionIdSchema).default([]),
    numericValue: z.number().finite().nullable().optional(),
    tolerance: z.number().nonnegative().finite().nullable().optional(),
    unit: z.string().nullable().optional(),
    acceptedTexts: z.array(z.string().trim()).default([]),
    stepByStepSolutionLatex: z.string().trim().min(5),
    socraticPrompts: z.array(z.string().trim()).default([]),
    sourcePage: z.number().int().positive().nullable().optional(),
    sourceSection: z.string().trim().nullable().optional(),
    conceptStage: z
      .enum(['origin', 'formula', 'intuition', 'boundary', 'trap', 'application'])
      .nullable()
      .optional(),
    conceptTakeawayLatex: z.string().trim().nullable().optional(),
  })
  .superRefine((item, ctx) => {
    if (item.type === 'single_choice' || item.type === 'spot_the_error') {
      if (item.options.length !== 4) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${item.type} phải có đúng 4 phương án A, B, C, D`,
        });
      }
      if (item.correctOptionIds.length !== 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${item.type} phải có đúng 1 đáp án đúng`,
        });
      }
    } else if (item.type === 'multi_choice') {
      if (item.options.length !== 4) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'multi_choice phải có đúng 4 phương án A, B, C, D',
        });
      }
      if (item.correctOptionIds.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'multi_choice phải có từ 2 đáp án đúng trở lên',
        });
      }
    } else if (item.type === 'short_answer') {
      const hasNumeric =
        item.numericValue !== null &&
        item.numericValue !== undefined &&
        Number.isFinite(item.numericValue);
      const hasTexts = item.acceptedTexts.some((t) => t.length > 0);
      if (!hasNumeric && !hasTexts) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            'short_answer phải có numericValue hợp lệ hoặc ít nhất 1 acceptedTexts',
        });
      }
    }
  });

export type AiExtractedTopic = z.infer<typeof aiExtractedTopicSchema>;
export type AiQuestionItem = z.infer<typeof aiQuestionItemSchema>;

export function validateAndSanitizeAiQuestions(
  rawItems: unknown[],
  context: {
    documentId: string;
    topicMapByTitle: Map<string, string>;
    fallbackTopicId: string;
    fallbackSourcePage?: number;
    parentQuestionId?: string;
  }
): { validQuestions: QuestionRecord[]; errors: string[] } {
  const validQuestions: QuestionRecord[] = [];
  const errors: string[] = [];

  for (let i = 0; i < rawItems.length; i += 1) {
    const parsed = aiQuestionItemSchema.safeParse(rawItems[i]);
    if (!parsed.success) {
      const msg = parsed.error.issues.map((iss) => iss.message).join('; ');
      errors.push(`Câu #${i + 1}: ${msg}`);
      continue;
    }

    const q = parsed.data;
    const normalizedTitle = q.topicTitle.trim().toLowerCase();
    let matchedTopicId = context.topicMapByTitle.get(normalizedTitle);
    if (!matchedTopicId) {
      for (const [titleKey, topicId] of context.topicMapByTitle.entries()) {
        if (
          titleKey.includes(normalizedTitle) ||
          normalizedTitle.includes(titleKey)
        ) {
          matchedTopicId = topicId;
          break;
        }
      }
    }
    const topicId = matchedTopicId ?? context.fallbackTopicId;

    const cleanOptions =
      q.type === 'short_answer'
        ? []
        : q.options.map((opt, idx) => ({
            id: (['A', 'B', 'C', 'D'][idx] ?? opt.id) as OptionId,
            contentLatex: sanitizeLatexInJson(opt.contentLatex),
            trapDiagnosis: sanitizeLatexInJson(opt.trapDiagnosis),
          }));

    const cleanTexts = q.acceptedTexts
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    if (
      q.type === 'short_answer' &&
      cleanTexts.length === 0 &&
      q.numericValue !== null &&
      q.numericValue !== undefined
    ) {
      cleanTexts.push(String(q.numericValue));
    }

    const defaultTolerance =
      q.numericValue !== null && q.numericValue !== undefined
        ? q.tolerance ?? Math.max(0.01, Math.abs(q.numericValue) * 0.015)
        : undefined;

    const record: QuestionRecord = {
      id: createId('q'),
      documentId: context.documentId,
      topicId,
      type: q.type,
      difficulty: q.difficulty as DifficultyTier,
      isFeynmanCheck: q.isFeynmanCheck,
      trapCategory: q.trapCategory,
      stemLatex: sanitizeLatexInJson(q.stemLatex),
      intuitionHintLatex: sanitizeLatexInJson(q.intuitionHintLatex),
      options: cleanOptions,
      correctOptionIds:
        q.type === 'short_answer' ? [] : q.correctOptionIds,
      shortAnswerSpec:
        q.type === 'short_answer'
          ? {
              numericValue: q.numericValue ?? undefined,
              tolerance: defaultTolerance,
              unit: q.unit?.trim() || undefined,
              acceptedTexts: cleanTexts,
            }
          : undefined,
      stepByStepSolutionLatex: sanitizeLatexInJson(
        q.stepByStepSolutionLatex
      ),
      socraticPrompts:
        q.socraticPrompts.length > 0
          ? q.socraticPrompts.slice(0, 3).map(sanitizeLatexInJson)
          : [
              'Tại sao đáp án gây nhiễu phổ biến lại bị loại trừ?',
              'Điều kiện biên nào cần kiểm tra trước khi áp dụng công thức?',
              'Làm sao kiểm chứng nhanh kết quả bằng phân tích thứ nguyên SI?',
            ],
      sourcePage: q.sourcePage ?? context.fallbackSourcePage,
      sourceSection: q.sourceSection?.trim() || undefined,
      conceptStage: q.conceptStage
        ? (q.conceptStage as ConceptStage)
        : undefined,
      conceptTakeawayLatex: q.conceptTakeawayLatex?.trim()
        ? sanitizeLatexInJson(q.conceptTakeawayLatex.trim())
        : undefined,
      parentQuestionId: context.parentQuestionId,
      updatedAt: Date.now(),
    };

    validQuestions.push(record);
  }

  return { validQuestions, errors };
}

export function normalizePriorityTag(tag: string): TopicPriorityTag {
  if (tag === 'core' || tag === 'high_yield' || tag === 'trap_heavy') {
    return tag;
  }
  return 'core';
}

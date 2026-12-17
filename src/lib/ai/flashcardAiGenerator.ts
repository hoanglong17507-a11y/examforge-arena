import { Type, type Schema } from '@google/genai';
import { z } from 'zod';
import {
  callProviderStructuredJson,
  type UnifiedContentPart,
} from '@/lib/ai/providerAdapter';
import { scheduleBackgroundCloudSync } from '@/lib/cloud/syncEngine';
import { db, ensureUserStats } from '@/lib/db/dexie';
import { sanitizeLatexInJson } from '@/lib/math/latexSanitizer';
import {
  getActiveProviderProfile,
  hasAnyConfiguredProvider,
} from '@/lib/settings/aiProviders';
import { createId } from '@/lib/utils/id';
import type { CustomFlashcardRecord, TopicRecord } from '@/types/arena';

const aiFlashcardBatchSchema = z.object({
  cards: z
    .array(
      z.object({
        frontLatex: z.string().min(3),
        backLatex: z.string().min(3),
        tag: z.string().optional(),
      })
    )
    .min(1),
});

const FLASHCARD_GEMINI_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    cards: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          frontLatex: {
            type: Type.STRING,
            description:
              'Câu hỏi gợi nhớ / tên công thức / bẫy ngắn bằng Markdown + KaTeX ($...$)',
          },
          backLatex: {
            type: Type.STRING,
            description:
              'Công thức chuẩn SI + giải thích bản chất + điều kiện áp dụng bằng Markdown + KaTeX',
          },
          tag: {
            type: Type.STRING,
            description: 'Nhãn ngắn 2-4 từ (VD: Công thức SI, Điều kiện biên)',
          },
        },
        required: ['frontLatex', 'backLatex'],
      },
    },
  },
  required: ['cards'],
};

export async function generateAiFlashcardsForTopic(params: {
  topic: TopicRecord;
  courseId?: string;
  count?: number;
}): Promise<CustomFlashcardRecord[]> {
  if (!hasAnyConfiguredProvider()) {
    throw new Error(
      'Chưa có API Key AI. Bạn vẫn có thể dùng toàn bộ Flashcard tự động hoặc thêm thẻ tay miễn phí.'
    );
  }
  const { topic, courseId, count = 5 } = params;
  const profile = getActiveProviderProfile();

  const contextText = [
    `Chương: ${topic.title}`,
    `Tóm tắt: ${topic.summary}`,
    topic.keyFormulasLatex.length > 0
      ? `Công thức cốt lõi: ${topic.keyFormulasLatex.map((f) => `$${f}$`).join('; ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const parts: UnifiedContentPart[] = [
    {
      type: 'text',
      text: `Hãy tạo ${count} thẻ Flashcard cô đọng để ôn thi cuối kì đại học cho nội dung sau:\n\n${contextText}`,
    },
  ];

  const raw = await callProviderStructuredJson<unknown>({
    profile,
    parts,
    systemInstruction:
      'Bạn là Trợ giảng Đại học. Tạo flashcard học thuộc nhanh bản chất, công thức SI và bẫy dấu/điều kiện biên. Dùng $...$ hoặc $$...$$ hợp lệ và escape kép LaTeX trong JSON (\\\\frac, \\\\theta). Trả về JSON đúng schema {"cards":[...]}.',
    geminiSchema: FLASHCARD_GEMINI_SCHEMA,
    jsonSchemaHint:
      '{"cards":[{"frontLatex":"...","backLatex":"...","tag":"Công thức SI"}]}',
  });

  const parsed = aiFlashcardBatchSchema.parse(raw);
  const now = Date.now();
  const records: CustomFlashcardRecord[] = parsed.cards.map((c, idx) => ({
    id: createId(`fc-ai-${idx}`),
    courseId,
    topicId: topic.id,
    documentId: topic.documentId,
    frontLatex: sanitizeLatexInJson(c.frontLatex),
    backLatex: sanitizeLatexInJson(c.backLatex),
    tag: c.tag?.trim() || 'AI Flashcard',
    source: 'ai',
    createdAt: now + idx,
    updatedAt: now + idx,
  }));

  await ensureUserStats();
  await db.userStats
    .where('id')
    .equals('singleton')
    .modify((s) => {
      s.customFlashcards = [...(s.customFlashcards ?? []), ...records];
      s.updatedAt = now;
    });
  scheduleBackgroundCloudSync();
  return records;
}

import { db } from '@/lib/db/dexie';
import {
  callProviderChat,
  callProviderStructuredJson,
} from '@/lib/ai/providerAdapter';
import {
  redemptionQuestionResponseSchema,
  validateAndSanitizeAiQuestions,
} from '@/lib/ai/schemas';
import { sanitizeLatexInJson } from '@/lib/math/latexSanitizer';
import {
  getActiveProviderProfile,
  hasAnyConfiguredProvider,
} from '@/lib/settings/aiProviders';
import { createId } from '@/lib/utils/id';
import type { OptionId, QuestionRecord } from '@/types/arena';

export interface SocraticMessage {
  role: 'user' | 'model';
  text: string;
}

export async function askSocraticTutor(params: {
  question: QuestionRecord;
  chosenOptionIds?: OptionId[];
  chosenText?: string;
  history: SocraticMessage[];
  userMessage: string;
  signal?: AbortSignal;
}): Promise<{ reply: string; mode: 'ai' | 'offline_demo' }> {
  const { question, chosenOptionIds, chosenText, history, userMessage, signal } =
    params;

  const chosenSummary =
    question.type === 'short_answer'
      ? `Người học nhập: "${chosenText ?? '(trống)'}"`
      : `Người học chọn phương án: ${chosenOptionIds?.join(', ') || '(chưa chọn)'}`;

  if (hasAnyConfiguredProvider()) {
    const profile = getActiveProviderProfile();
    const systemInstruction = `Bạn là Gia sư Socratic Vật lý & Toán Đại học sắc bén.
Ngữ cảnh câu hỏi:
- Đề bài: ${question.stemLatex}
- Phân loại bẫy: ${question.trapCategory}
- ${chosenSummary}
- Đáp án đúng: ${question.correctOptionIds.join(', ') || question.shortAnswerSpec?.acceptedTexts[0] || ''}
- Lời giải chuẩn: ${question.stepByStepSolutionLatex}

Hãy trả lời ngắn gọn (3–5 câu), súc tích bằng tiếng Việt, dùng KaTeX ($...$ hoặc $$...$$) và đặt thêm 1 câu hỏi gợi mở giúp sinh viên tự kiểm chứng bản chất, kiểm tra dấu hoặc thứ nguyên SI.`;

    const reply = await callProviderChat({
      profile,
      systemInstruction,
      history,
      userMessage,
      signal,
    });

    return {
      reply: sanitizeLatexInJson(reply),
      mode: 'ai',
    };
  }

  const pickedOptions = question.options.filter((o) =>
    chosenOptionIds?.includes(o.id)
  );
  const trapNote =
    pickedOptions.length > 0
      ? pickedOptions
          .map((o) => `- **Phương án ${o.id}:** ${o.trapDiagnosis}`)
          .join('\n')
      : '';

  const lowerMsg = userMessage.toLowerCase();
  let angle = '';

  if (
    lowerMsg.includes('dấu') ||
    lowerMsg.includes('ngược') ||
    lowerMsg.includes('bước')
  ) {
    angle =
      'Hãy kiểm tra lại quy ước dấu, chiều pháp tuyến/đường đi hoặc quy tắc đạo hàm/nguyên hàm ngay tại bước chuyển tiếp.';
  } else if (
    lowerMsg.includes('đơn vị') ||
    lowerMsg.includes('thứ nguyên') ||
    lowerMsg.includes('si')
  ) {
    angle =
      'Mẹo kiểm tra thứ nguyên SI: quy đổi mọi tiền tố ($\\text{mH} \\to 10^{-3}\\text{H}$, $\\text{ms} \\to 10^{-3}\\text{s}$, $\\text{cm} \\to 10^{-2}\\text{m}$) trước khi bấm máy.';
  } else {
    angle =
      'Thử xét một trường hợp biên hoặc trường hợp suy biến đơn giản (VD: cho một tham số tiến về $0$ hoặc $1$) để xem công thức có còn hợp lý không.';
  }

  const offlineReply = [
    `**Gợi ý Socratic (Chế độ Demo Offline):**`,
    trapNote || `**Trọng tâm bẫy (${question.trapCategory}):** ${angle}`,
    question.intuitionHintLatex
      ? `**Nguyên lý cốt lõi:** ${question.intuitionHintLatex}`
      : '',
    `> *Câu hỏi kiểm tra lại cho bạn:* Theo bạn, nếu thay đổi điều kiện biên hoặc kiểm tra lại thứ nguyên SI ở kết quả đúng (${question.correctOptionIds.join(', ') || question.shortAnswerSpec?.acceptedTexts[0] || ''}), đại lượng nào quyết định trực tiếp dấu và hệ số?`,
  ]
    .filter(Boolean)
    .join('\n\n');

  return {
    reply: sanitizeLatexInJson(offlineReply),
    mode: 'offline_demo',
  };
}

function buildOfflineRedemptionVariant(
  original: QuestionRecord
): QuestionRecord {
  const variantId = createId('q-redemp');
  const now = Date.now();

  if (
    original.type === 'short_answer' &&
    original.shortAnswerSpec?.numericValue !== undefined
  ) {
    const origVal = original.shortAnswerSpec.numericValue;
    const doubledVal = Number((origVal * 2).toFixed(3));
    const unit = original.shortAnswerSpec.unit
      ? ` ${original.shortAnswerSpec.unit}`
      : '';
    return {
      ...original,
      id: variantId,
      parentQuestionId: original.id,
      stemLatex: `**[Biến thể Phục Thù ×2]** Giả sử các điều kiện vật lý/hình học của bài toán gốc được giữ nguyên, nhưng hệ số tỷ lệ đầu ra tăng **gấp đôi** so với bài toán sau:\n\n${original.stemLatex}\n\nHãy tính giá trị mới${unit ? ` (đơn vị${unit})` : ''}:`,
      shortAnswerSpec: {
        numericValue: doubledVal,
        tolerance: Math.max(
          0.02,
          (original.shortAnswerSpec.tolerance ?? 0.05) * 2
        ),
        unit: original.shortAnswerSpec.unit,
        acceptedTexts: [String(doubledVal)],
      },
      stepByStepSolutionLatex: `Từ kết quả bài gốc bằng $${origVal}${unit}$, khi nhân đôi hệ số tỷ lệ ta thu được giá trị phục thù là $${doubledVal}${unit}$.\n\n${original.stepByStepSolutionLatex}`,
      updatedAt: now,
    };
  }

  if (original.options.length === 4) {
    if (original.type === 'spot_the_error') {
      return {
        ...original,
        id: variantId,
        parentQuestionId: original.id,
        stemLatex: `**[Phục Thù — Kiểm Tra Lại Tư Duy]** Đọc thật kỹ dấu và hệ số từng bước để không mắc lại bẫy **${original.trapCategory}**:\n\n${original.stemLatex}`,
        updatedAt: now,
      };
    }

    const shifted = [
      original.options[1],
      original.options[2],
      original.options[3],
      original.options[0],
    ];
    const idSlots: OptionId[] = ['A', 'B', 'C', 'D'];
    const oldToNew = new Map<OptionId, OptionId>();
    const newOptions = shifted.map((opt, idx) => {
      const newId = idSlots[idx];
      oldToNew.set(opt.id, newId);
      return {
        ...opt,
        id: newId,
      };
    });

    const newCorrectIds = original.correctOptionIds
      .map((oldId) => oldToNew.get(oldId))
      .filter((id): id is OptionId => Boolean(id));

    return {
      ...original,
      id: variantId,
      parentQuestionId: original.id,
      stemLatex: `**[Phục Thù Ngay — Phiên Bản Đảo Cấu Trúc]** Hãy áp dụng đúng nguyên lý vừa phân tích để giải lại câu hỏi sau:\n\n${original.stemLatex}`,
      options: newOptions,
      correctOptionIds: newCorrectIds,
      updatedAt: now,
    };
  }

  return {
    ...original,
    id: variantId,
    parentQuestionId: original.id,
    updatedAt: now,
  };
}

export async function generateRedemptionVariant(params: {
  question: QuestionRecord;
  topicTitle: string;
  signal?: AbortSignal;
}): Promise<{ variant: QuestionRecord; source: 'ai' | 'offline_demo' }> {
  const { question, topicTitle, signal } = params;

  if (hasAnyConfiguredProvider()) {
    const profile = getActiveProviderProfile();
    try {
      const systemInstruction = `Bạn là Chuyên gia Ra Đề Thi Đại Học.
Sinh viên vừa làm sai một câu hỏi thuộc chủ đề "${topicTitle}" với bẫy "${question.trapCategory}".
Hãy tạo NGAY 1 câu hỏi BIẾN THỂ MỚI ("Phục thù ngay") cùng dạng (${question.type}), cùng mức độ (${question.difficulty}), kiểm tra cùng nguyên lý cốt lõi nhưng ĐỔI SỐ LIỆU / HÀM SỐ / TÌNH HUỐNG để sinh viên tự giải lại thật sự.
Tuân thủ tuyệt đối chuẩn SI, KaTeX (\\\\frac, \\\\theta) và JSON schema.`;

      const prompt = `Câu hỏi gốc:\n${question.stemLatex}\n\nĐáp án đúng gốc: ${question.correctOptionIds.join(', ') || question.shortAnswerSpec?.acceptedTexts[0] || ''}\nHãy sinh 1 câu biến thể mới với topicTitle = "${topicTitle}".`;

      const raw = await callProviderStructuredJson<{ question?: unknown }>({
        profile,
        parts: [{ type: 'text', text: prompt }],
        systemInstruction,
        geminiSchema: redemptionQuestionResponseSchema,
        jsonSchemaHint:
          '{ "question": { "topicTitle": string, "type": string, "difficulty": 1|2|3, "isFeynmanCheck": boolean, "trapCategory": string, "stemLatex": string, "intuitionHintLatex": string, "options": [...], "correctOptionIds": [...], "numericValue": number|null, "tolerance": number|null, "unit": string|null, "acceptedTexts": string[], "stepByStepSolutionLatex": string, "socraticPrompts": string[], "sourcePage": number|null, "sourceSection": string|null } }',
        signal,
      });

      if (raw?.question) {
        const topicMap = new Map<string, string>([
          [topicTitle.trim().toLowerCase(), question.topicId],
        ]);
        const validated = validateAndSanitizeAiQuestions([raw.question], {
          documentId: question.documentId,
          topicMapByTitle: topicMap,
          fallbackTopicId: question.topicId,
          parentQuestionId: question.id,
        });

        if (validated.validQuestions.length > 0) {
          const variant = {
            ...validated.validQuestions[0],
            sourcePage: question.sourcePage,
            sourceSection: question.sourceSection,
          };
          await db.questions.put(variant);
          return { variant, source: 'ai' };
        }
      }
    } catch {
      // Fallback sang biến thể offline an toàn nếu gọi AI lỗi hoặc hết quota
    }
  }

  const offlineVariant = buildOfflineRedemptionVariant(question);
  await db.questions.put(offlineVariant);
  return { variant: offlineVariant, source: 'offline_demo' };
}

import type { OptionId, QuestionRecord } from '@/types/arena';

export interface EvaluationResult {
  isCorrect: boolean;
  reason: string;
}

function normalizeTextToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/,/g, '.')
    .replace(/π/g, 'pi')
    .replace(/\s+/g, '');
}

/**
 * Thử phân tích chuỗi nhập vào (số thập phân, phân số a/b, biểu thức có pi, hoặc số kèm đơn vị)
 */
function parseNumericInput(raw: string, expectedUnit?: string): number | null {
  let cleaned = raw.trim().replace(/,/g, '.').replace(/\s+/g, '');
  if (!cleaned) return null;

  if (expectedUnit) {
    const unitEscaped = expectedUnit
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    cleaned = cleaned.replace(new RegExp(`${unitEscaped}$`, 'i'), '');
  }

  // Bỏ phần chữ cái đơn vị ở cuối (VD: "4V", "1.8v", "12J") nếu không phải "pi"
  if (!/pi$/i.test(cleaned)) {
    cleaned = cleaned.replace(/[a-zA-Z°]+$/, '');
  }

  // Hỗ trợ phân số đơn giản dạng a/b (VD: "2/3", "-1/2")
  const fractionMatch = cleaned.match(/^([+-]?\d+(?:\.\d+)?)\/([+-]?\d+(?:\.\d+)?)$/);
  if (fractionMatch) {
    const num = Number(fractionMatch[1]);
    const den = Number(fractionMatch[2]);
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
      return num / den;
    }
  }

  // Hỗ trợ hệ số nhân pi (VD: "2pi", "2*pi", "pi")
  const piMatch = cleaned.match(/^([+-]?\d*(?:\.\d+)?)?\*?pi$/i);
  if (piMatch) {
    const coeffStr = piMatch[1];
    const coeff =
      !coeffStr || coeffStr === '+'
        ? 1
        : coeffStr === '-'
          ? -1
          : Number(coeffStr);
    if (Number.isFinite(coeff)) {
      return coeff * Math.PI;
    }
  }

  const direct = Number(cleaned);
  return Number.isFinite(direct) ? direct : null;
}

export function evaluateAnswer(
  question: QuestionRecord,
  submission: {
    selectedOptionIds?: OptionId[];
    shortAnswerText?: string;
  }
): EvaluationResult {
  if (question.type === 'short_answer') {
    const raw = submission.shortAnswerText ?? '';
    const trimmed = raw.trim();
    if (!trimmed) {
      return { isCorrect: false, reason: 'Bạn chưa nhập kết quả.' };
    }

    const spec = question.shortAnswerSpec;
    if (!spec) {
      return { isCorrect: false, reason: 'Thiếu cấu hình đáp án chuẩn.' };
    }

    const normInput = normalizeTextToken(trimmed);
    const normUnit = spec.unit ? normalizeTextToken(spec.unit) : '';
    const normWithoutUnit =
      normUnit && normInput.endsWith(normUnit)
        ? normInput.slice(0, normInput.length - normUnit.length)
        : normInput;

    const acceptedNormalized = spec.acceptedTexts.map(normalizeTextToken);
    if (
      acceptedNormalized.includes(normInput) ||
      acceptedNormalized.includes(normWithoutUnit)
    ) {
      return {
        isCorrect: true,
        reason: 'Khớp chính xác biểu thức/giá trị chuẩn.',
      };
    }

    if (spec.numericValue !== undefined && Number.isFinite(spec.numericValue)) {
      const parsedNum = parseNumericInput(trimmed, spec.unit);
      const tolerance =
        spec.tolerance ?? Math.max(0.01, Math.abs(spec.numericValue) * 0.015);
      if (
        parsedNum !== null &&
        Math.abs(parsedNum - spec.numericValue) <= tolerance
      ) {
        return {
          isCorrect: true,
          reason: `Đạt trong ngưỡng dung sai số học (±${tolerance}).`,
        };
      }
      return {
        isCorrect: false,
        reason: `Giá trị bạn nhập (${trimmed}) lệch khỏi đáp án chuẩn ${spec.acceptedTexts[0] ?? spec.numericValue}${spec.unit ? ` ${spec.unit}` : ''}.`,
      };
    }

    return {
      isCorrect: false,
      reason: `Đáp án "${trimmed}" chưa khớp biểu thức chuẩn ${spec.acceptedTexts[0] ?? ''}.`,
    };
  }

  // single_choice, multi_choice, spot_the_error
  const chosen = [...new Set(submission.selectedOptionIds ?? [])].sort();
  const expected = [...new Set(question.correctOptionIds)].sort();

  if (chosen.length === 0) {
    return { isCorrect: false, reason: 'Chưa chọn phương án nào.' };
  }

  const exactMatch =
    chosen.length === expected.length &&
    chosen.every((val, idx) => val === expected[idx]);

  if (exactMatch) {
    return { isCorrect: true, reason: 'Chính xác tuyệt đối!' };
  }

  return {
    isCorrect: false,
    reason:
      question.type === 'multi_choice'
        ? `Cần chọn đầy đủ tổ hợp đáp án đúng (${expected.join(', ')}).`
        : `Đáp án đúng là ${expected.join(', ')}.`,
  };
}

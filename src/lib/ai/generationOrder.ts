export type GenerationDifficultyPreset = 'concept_core' | 'balanced' | 1 | 2 | 3;

export interface GenerationOrderConfig {
  difficultyPreset: GenerationDifficultyPreset;
  customOrder?: string;
}

export interface DifficultyPresetMeta {
  value: GenerationDifficultyPreset;
  shortLabel: string;
  title: string;
  description: string;
  promptRule: string;
  activeClass: string;
}

export const DIFFICULTY_ORDER_PRESETS: DifficultyPresetMeta[] = [
  {
    value: 'concept_core',
    shortLabel: 'Bản chất → Vận dụng',
    title: 'Khuyên dùng thi tự luận',
    description:
      '70% câu xoáy sâu gốc rễ, công thức, trực giác, giới hạn & bẫy tự luận; 30% cuối là bài tính toán bản chất không dễ quá.',
    promptRule:
      'CHUỖI 6 NẤC BẢN CHẤT CHƯƠNG (BẮT BUỘC GẮN conceptStage & conceptTakeawayLatex 1 dòng cho mọi câu):\n- ~70% câu hỏi thuộc 5 nấc đầu (tránh bấm số lẻ dài dòng): "origin" (ý nghĩa/gốc rễ định lý), "formula" (hệ thức chuẩn SI), "intuition" (biến thiên định tính Feynman), "boundary" (điều kiện áp dụng/giới hạn/bão hòa/t=+0/t→∞), "trap" (ngược dấu/bước giải sai tự luận).\n- ~30% câu hỏi cuối thuộc "application" (difficulty 2–3): bài tính toán có chiều sâu nhưng gọn đẹp, ĐÒI HỎI hiểu bản chất trước mới giải nhanh được (không đố bấm máy tính số lẻ).',
    activeClass: 'bg-[#EDE9FE] text-[#5B21B6]',
  },
  {
    value: 1,
    shortLabel: 'Mức 1',
    title: 'Nắm bản chất',
    description:
      'Định nghĩa cốt lõi, ý nghĩa vật lý/toán học, điều kiện áp dụng định lý, câu hỏi "vì sao".',
    promptRule:
      'Tập trung 100% ở Mức 1 (difficulty = 1): Kiểm tra định nghĩa cốt lõi, ý nghĩa vật lý/toán học, điều kiện áp dụng định lý và câu hỏi định tính "vì sao" / biến thiên trực giác. Tránh tính toán dài dòng.',
    activeClass: 'bg-[#D1FAE5] text-[#065F46]',
  },
  {
    value: 2,
    shortLabel: 'Mức 2',
    title: 'Vận dụng giải nhanh',
    description:
      'Bài tập tính toán ngắn, đọc đồ thị/sơ đồ, biến đổi công thức 2–3 bước chuẩn SI.',
    promptRule:
      'Tập trung ở Mức 2 (difficulty = 2): Bài tập tính toán nhanh, đọc thông số từ đồ thị/mạch điện/hình vẽ và biến đổi công thức 2–3 bước theo đúng đơn vị SI.',
    activeClass: 'bg-[#DBEAFE] text-[#1E40AF]',
  },
  {
    value: 3,
    shortLabel: 'Mức 3',
    title: 'Bẫy đề thi cuối kì',
    description:
      'Nhầm dấu, thiếu điều kiện biên, trường hợp suy biến, đổi đơn vị SI, đáp án nhiễu kinh điển.',
    promptRule:
      'Tập trung tối đa ở Mức 3 (difficulty = 3): Cài các bẫy đề thi cuối kì kinh điển như ngược dấu, thiếu điều kiện biên, trường hợp suy biến, đổi đơn vị SI, và các bước giải sai tinh vi.',
    activeClass: 'bg-[#FFE4E6] text-[#9F1239]',
  },
  {
    value: 'balanced',
    shortLabel: 'Trộn 3 mức',
    title: 'Phủ đều bản chất → bẫy',
    description: 'Phân bổ cân đối Mức 1, Mức 2 và Mức 3 như đề chuẩn.',
    promptRule:
      'Phủ đều cả 3 mức độ: difficulty = 1 (nắm bản chất, điều kiện định lý), difficulty = 2 (vận dụng giải nhanh, đọc đồ thị/sơ đồ), difficulty = 3 (bẫy đề thi cuối kì, ngược dấu, điều kiện biên, đổi đơn vị SI).',
    activeClass: 'bg-[#FEF3C7] text-[#92400E]',
  },
];

export const CUSTOM_ORDER_CHIPS: string[] = [
  'Ưu tiên câu dạng tìm bước giải sai (spot_the_error)',
  'Tập trung biến đổi công thức & kiểm tra điều kiện biên',
  'Giữ đúng 100% ký hiệu & quy ước dấu trong slide gốc',
  'Tăng câu định tính hiểu bản chất (Feynman Check)',
  'Ra nhiều câu tính toán ngắn có đơn vị SI dễ nhầm',
];

export function buildGenerationOrderPrompt(
  preset: GenerationDifficultyPreset = 'balanced',
  customOrder?: string
): string {
  const presetMeta =
    DIFFICULTY_ORDER_PRESETS.find((item) => item.value === preset) ??
    DIFFICULTY_ORDER_PRESETS[0];
  const trimmedOrder = customOrder?.trim() ?? '';

  if (!trimmedOrder) {
    return `CHẾ ĐỘ ĐỘ KHÓ MỤC TIÊU (${presetMeta.shortLabel} — ${presetMeta.title}):\n${presetMeta.promptRule}`;
  }

  return `ƯU TIÊN CAO NHẤT — YÊU CẦU RIÊNG CỦA NGƯỜI DÙNG (BẮT BUỘC TUÂN THỦ):\n"${trimmedOrder}"\n\nCHẾ ĐỘ ĐỘ KHÓ KẾT HỢP (${presetMeta.shortLabel} — ${presetMeta.title}):\n${presetMeta.promptRule}`;
}

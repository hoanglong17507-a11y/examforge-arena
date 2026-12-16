export type PetRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface PetDefinition {
  id: string;
  name: string;
  rarity: PetRarity;
  price: number;
  image: string;
  tagline: string;
  idleLines: string[];
  victoryLines: string[];
}

export interface PetRarityMeta {
  label: string;
  hex: string;
  badgeClass: string;
  cardClass: string;
  glowStyle: string;
}

export const PET_RARITY_META: Record<PetRarity, PetRarityMeta> = {
  common: {
    label: 'Phổ thông',
    hex: '#22C55E',
    badgeClass: 'border-[#18181B] bg-[#DCFCE7] text-[#15803D]',
    cardClass: 'border-[#22C55E] bg-[#F0FDF4]',
    glowStyle: 'drop-shadow(0 6px 14px rgba(34, 197, 94, 0.38))',
  },
  rare: {
    label: 'Hiếm',
    hex: '#3B82F6',
    badgeClass: 'border-[#18181B] bg-[#DBEAFE] text-[#1D4ED8]',
    cardClass: 'border-[#3B82F6] bg-[#EFF6FF]',
    glowStyle: 'drop-shadow(0 8px 18px rgba(59, 130, 246, 0.45))',
  },
  epic: {
    label: 'Sử thi',
    hex: '#A855F7',
    badgeClass: 'border-[#18181B] bg-[#F3E8FF] text-[#7E22CE]',
    cardClass: 'border-[#A855F7] bg-[#FAF5FF]',
    glowStyle: 'drop-shadow(0 10px 22px rgba(168, 85, 247, 0.52))',
  },
  legendary: {
    label: 'Huyền thoại',
    hex: '#F59E0B',
    badgeClass: 'border-[#18181B] bg-[#FEF3C7] text-[#B45309]',
    cardClass: 'border-[#F59E0B] bg-[#FFFBEB]',
    glowStyle: 'drop-shadow(0 12px 26px rgba(245, 158, 11, 0.6))',
  },
};

export const PET_CATALOG: PetDefinition[] = [
  {
    id: '01-capybara',
    name: 'Capybara Thư Thái',
    rarity: 'common',
    price: 1800,
    image: '/pets/01-capybara.webp',
    tagline: 'Bình tĩnh trước mọi đề thi cuối kì dài 6 trang.',
    idleLines: [
      'Thở sâu nào bạn ơi, giữ đầu lạnh thì công thức tự hiện ra!',
      'Đừng vội chọn đáp án A khi chưa kiểm tra lại dấu trừ nhé.',
      'Một vòng ôn Kho Lỗi Sai nhẹ là đủ vững tâm rồi!',
    ],
    victoryLines: [
      'Quá chill mà vẫn ăn điểm tuyệt đối — đỉnh thật sự!',
      'Bình tĩnh giải quyết gọn đẹp từng câu, xứng đáng một tràng pháo tay!',
    ],
  },
  {
    id: '02-tabby-cat',
    name: 'Mèo Mướp Học Bá',
    rarity: 'common',
    price: 2400,
    image: '/pets/02-tabby-cat.webp',
    tagline: 'Soi kỹ từng bước biến đổi toán học không trượt nét nào.',
    idleLines: [
      'Cầm bút nháp lên nào, đọc kỹ điều kiện biên trước khi tính!',
      'Meow~ Bẫy đổi đơn vị SI không qua nổi cặp kính này đâu.',
      'Cứ làm 5 câu nhanh là tay nghề nóng máy ngay!',
    ],
    victoryLines: [
      'Meow! Lập luận sắc bén từng bước, không dính một cái bẫy nào!',
      'Đọc đề chuẩn từng chữ — phong độ này đi thi là hốt điểm!',
    ],
  },
  {
    id: '03-shiba',
    name: 'Shiba Khăn Len',
    rarity: 'common',
    price: 3000,
    image: '/pets/03-shiba.webp',
    tagline: 'Nhiệt huyết cày đêm giữ lửa chuỗi Combo bất bại.',
    idleLines: [
      'Gâu! Hôm nay làm một trận 60 Giây Cấp Tốc phá kỷ lục không?',
      'Combo càng cao XP càng nhiều — chiến tiếp thôi bạn tôi!',
      'Còn câu sai nào trong Kho chưa phục thù? Xử nó ngay!',
    ],
    victoryLines: [
      'Gâu gâu! Đuôi vẫy tít mù mừng bạn vừa cân sạch vòng thi!',
      'Năng lượng quá cháy — chuỗi trả lời đúng đẹp như mơ!',
    ],
  },
  {
    id: '04-snowy-owl',
    name: 'Cú Tuyết Thông Thái',
    rarity: 'rare',
    price: 7200,
    image: '/pets/04-snowy-owl.webp',
    tagline: 'Nhìn thấu bản chất vật lý và định lý ẩn sau cuộn giấy cổ.',
    idleLines: [
      'Thuộc vẹt dễ quên, hiểu bản chất mới là vũ khí tối thượng.',
      'Trước khi bấm nút, hãy thử kiểm tra thứ nguyên hai vế!',
      'Ôn SRS đúng lúc giúp nhớ sâu gấp 3 lần thức khuya.',
    ],
    victoryLines: [
      'Tư duy mạch lạc, nắm trọn gốc rễ định lý — xuất sắc!',
      'Cuộn tri thức lại dày thêm một bậc rồi đó!',
    ],
  },
  {
    id: '05-arctic-fox',
    name: 'Cáo Bắc Cực Pha Lê',
    rarity: 'rare',
    price: 9000,
    image: '/pets/05-arctic-fox.webp',
    tagline: 'Phản xạ chớp nhoáng trong các vòng Đấu Trường áp lực giờ.',
    idleLines: [
      'Nhanh nhưng chuẩn xác — từng tinh thể băng đều sắc bén!',
      'Thử chế độ Sinh Tồn 90s để ép tốc độ phản xạ xem nào!',
      'Đừng để bẫy suy biến làm chệch hướng tính toán nhé.',
    ],
    victoryLines: [
      'Tốc độ đáng nể! Phản xạ phòng thi của bạn sắc như pha lê!',
      'Nhanh gọn không một vết xước — chiến thắng hoàn hảo!',
    ],
  },
  {
    id: '06-cyber-turtle',
    name: 'Rùa Công Nghệ',
    rarity: 'rare',
    price: 10800,
    image: '/pets/06-cyber-turtle.webp',
    tagline: 'Mai giáp chuẩn xác cơ học — chậm mà chắc từng con số SI.',
    idleLines: [
      'Sai số cho phép nhỏ xíu thôi, nhớ làm tròn đúng chuẩn nhé!',
      'Giáp chắc rồi thì Trùm Cuối Kì có gõ cũng không sứt mẻ khiên.',
      'Hãy dùng quyền năng 50/50 đúng lúc để bảo toàn chuỗi combo.',
    ],
    victoryLines: [
      'Tính toán chuẩn từng bánh răng — hệ thống xác nhận chiến thắng!',
      'Giáp vững điểm cao, không gì xuyên thủng được bài làm này!',
    ],
  },
  {
    id: '07-pegasus',
    name: 'Kỳ Lân Tinh Tú',
    rarity: 'epic',
    price: 21000,
    image: '/pets/07-pegasus.webp',
    tagline: 'Sải cánh ánh sao nâng điểm Sẵn sàng thi vượt mốc 85%.',
    idleLines: [
      'Đôi cánh này chỉ bay cao cùng những chương đã phủ xanh!',
      'Còn chương nào đang đỏ trên Bản Đồ Nhiệt? Ta cùng dọn sạch nhé!',
      'Mỗi câu khó giải được là thêm một vì sao trên bờm sáng.',
    ],
    victoryLines: [
      'Tung cánh bay qua mọi bẫy đề thi! Quá rực rỡ!',
      'Ánh sao vinh quang đang tỏa sáng trên bảng điểm của bạn!',
    ],
  },
  {
    id: '08-spirit-fox',
    name: 'Cáo Tinh Linh Đa Vĩ',
    rarity: 'epic',
    price: 27000,
    image: '/pets/08-spirit-fox.webp',
    tagline: 'Bậc thầy đọc vị mọi bẫy nhiễu và ngụy biện trong đề AI.',
    idleLines: [
      'Ta nhìn thấy 3 đáp án nhiễu đang cố giăng bẫy — đừng mắc câu!',
      'Bí chỗ nào cứ bấm Gia sư Socratic hỏi vặn lại tới cùng nhé.',
      'Phục thù câu sai nhận gấp đôi XP — quá hời luôn!',
    ],
    victoryLines: [
      'Mọi ảo ảnh đánh lừa đều bị nhìn thấu! Chiến thắng quá mượt!',
      'Đa vĩ rực sáng mừng pha xử lý đỉnh cao không tì vết!',
    ],
  },
  {
    id: '09-celestial-dragon',
    name: 'Thiên Long Ngọc Lục Bảo',
    rarity: 'legendary',
    price: 48000,
    image: '/pets/09-celestial-dragon.webp',
    tagline: 'Hộ thần tối thượng của Đấu Trùm Cuối Kì hệ Vận dụng cao.',
    idleLines: [
      'Sẵn sàng tung đòn kết liễu Boss Cuối Kì để nhận x2.5 XP chưa?',
      'Hào quang ngọc lục bảo chứng giám bản lĩnh A+ của bạn!',
      'Càng câu khó Mức 3, sát thương đánh Trùm càng uy lực!',
    ],
    victoryLines: [
      'UY LỰC THIÊN LONG! Đỉnh cao tri thức — A+ gọi tên bạn!',
      'Khí thế rồng thiêng áp đảo toàn đấu trường! Quá xứng tầm Huyền thoại!',
    ],
  },
  {
    id: '10-solar-phoenix',
    name: 'Phượng Hoàng Thái Dương',
    rarity: 'legendary',
    price: 60000,
    image: '/pets/10-solar-phoenix.webp',
    tagline: 'Tái sinh rực rỡ từ Kho Lỗi Sai — biểu tượng bất bại mọi kỳ thi.',
    idleLines: [
      'Mỗi lần sửa sai là một lần tái sinh mạnh mẽ hơn gấp bội!',
      'Ánh dương rực cháy — không có kỳ thi cuối kì nào cản bước nổi!',
      'Chạm vào ta để nhận thêm hào quang tự tin trước giờ G nào!',
    ],
    victoryLines: [
      'PHƯỢNG HOÀNG TÁI SINH RỰC RỠ! Chiến thắng chói lòa nhất đấu trường!',
      'Hào quang Thái Dương tỏa sáng rực rỡ mừng nhà vô địch!',
    ],
  },
];

export function getPetById(id: string | null | undefined): PetDefinition | null {
  if (!id) return null;
  return PET_CATALOG.find((p) => p.id === id) ?? null;
}

export function getNextUnownedPetGoal(
  ownedPetIds: string[] | undefined,
  spendableXp: number
): { nextPet: PetDefinition; missingXp: number } | null {
  const owned = new Set(ownedPetIds ?? []);
  const unowned = PET_CATALOG.filter((p) => !owned.has(p.id)).sort(
    (a, b) => a.price - b.price
  );
  if (unowned.length === 0) return null;
  const target = unowned[0];
  return {
    nextPet: target,
    missingXp: Math.max(0, target.price - spendableXp),
  };
}

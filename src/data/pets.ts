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

export const PET_TIER_PRICE: Record<PetRarity, number> = {
  common: 5000,
  rare: 18000,
  epic: 50000,
  legendary: 110000,
};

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
  // ================= COMMON (8 Pet — 5.000 XP) =================
  {
    id: '01-capybara',
    name: 'Capybara Thư Thái',
    rarity: 'common',
    price: PET_TIER_PRICE.common,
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
    price: PET_TIER_PRICE.common,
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
    price: PET_TIER_PRICE.common,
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
    id: '11-flame-dragon',
    name: 'Rồng Lửa Nhỏ Bờm Cháy',
    rarity: 'common',
    price: PET_TIER_PRICE.common,
    image: '/pets/11-flame-dragon.webp',
    tagline: 'Bờm lửa rực sáng xua tan cơn buồn ngủ lúc 1 giờ sáng.',
    idleLines: [
      'Ngọn lửa ở đuôi đang cháy hừng hực — làm tiếp 5 câu nữa nào!',
      'Đừng để công thức đạo hàm nguội mất, bấm Sảnh Đấu ngay thôi!',
      'Sai một câu cũng không sao, lửa nhiệt huyết càng cháy mạnh hơn!',
    ],
    victoryLines: [
      'Khà khà! Đuôi lửa phừng phừng mừng chiến thắng giòn giã!',
      'Nhiệt huyết cháy hết mình — đề khó mấy cũng tan chảy!',
    ],
  },
  {
    id: '12-wind-dragon',
    name: 'Rồng Gió Xanh Da Trời',
    rarity: 'common',
    price: PET_TIER_PRICE.common,
    image: '/pets/12-wind-dragon.webp',
    tagline: 'Uyển chuyển lướt nhanh qua từng bài biến đổi phương trình.',
    idleLines: [
      'Nhẹ nhàng như làn gió, xử gọn từng câu trắc nghiệm thôi!',
      'Nếu gặp câu tính dài, thử dùng Mẹo Ước Lượng SI xem sao nhé.',
      'Tốc độ ổn định chính là bí quyết ăn trọn điểm 60s Cấp Tốc!',
    ],
    victoryLines: [
      'Vi vu lướt gió về đích — quá nhẹ nhàng và chuẩn xác!',
      'Nhịp giải mượt như mây bay, không vướng một lỗi nhỏ nào!',
    ],
  },
  {
    id: '13-smoke-dragon',
    name: 'Rồng Khói Đen Sừng Mũi',
    rarity: 'common',
    price: PET_TIER_PRICE.common,
    image: '/pets/13-smoke-dragon.webp',
    tagline: 'Lặng lẽ đánh hơi những chiếc bẫy ngược dấu tinh vi nhất.',
    idleLines: [
      'Khịt khịt... Có mùi bẫy đổi dấu đâu đây, đọc lại đề lần nữa nhé!',
      'Đôi cánh nhỏ nhưng mắt rất tinh, soi từng đơn vị m/s và rad/s!',
      'Mỗi lần tránh được bẫy là tích lũy thêm bản lĩnh phòng thi.',
    ],
    victoryLines: [
      'Hừm! Mọi màn sương đánh lạc hướng đều bị thổi bay sạch!',
      'Phản xạ né bẫy cực gắt — đúng chuẩn cao thủ phòng thi!',
    ],
  },
  {
    id: '14-earth-dragon',
    name: 'Rồng Đất Đá Nâu',
    rarity: 'common',
    price: PET_TIER_PRICE.common,
    image: '/pets/14-earth-dragon.webp',
    tagline: 'Vững như bàn thạch trên mọi nền tảng định lý cơ bản.',
    idleLines: [
      'Gốc rễ chắc thì bài vận dụng cao cỡ nào cũng không lung lay!',
      'Cứ ôn đều các chương Đỏ trên Bản Đồ Nhiệt trước đã nhé.',
      'Chậm một nhịp để kiểm tra dấu tích phân còn hơn sai oan!',
    ],
    victoryLines: [
      'Vững chắc như đá tảng! Kết quả này hoàn toàn xứng đáng!',
      'Nền tảng vững vàng đã đè bẹp mọi câu hỏi hóc búa!',
    ],
  },
  {
    id: '15-dust-dragon',
    name: 'Rồng Bụi Mây Cát',
    rarity: 'common',
    price: PET_TIER_PRICE.common,
    image: '/pets/15-dust-dragon.webp',
    tagline: 'Bé rồng xù bông luôn cổ vũ mỗi khi bạn mở sách ôn lại.',
    idleLines: [
      'Đuôi xù lên rồi kìa! Hôm nay mình cày chương nào đây bạn?',
      'Mỗi ngày ôn 15 phút là đủ đẩy sạch điểm mù trong Kho Lỗi Sai!',
      'Đừng bỏ cuộc ở câu khó — mở Gia Sư Socratic hỏi vặn ngay!',
    ],
    victoryLines: [
      'Tung bụi phép ăn mừng nào! Bạn làm tốt ngoài mong đợi luôn!',
      'Vẫy đôi cánh nhỏ chúc mừng pha ghi điểm cực cháy!',
    ],
  },

  // ================= RARE (6 Pet — 18.000 XP) =================
  {
    id: '04-snowy-owl',
    name: 'Cú Tuyết Thông Thái',
    rarity: 'rare',
    price: PET_TIER_PRICE.rare,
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
    price: PET_TIER_PRICE.rare,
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
    price: PET_TIER_PRICE.rare,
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
    id: '16-tribal-dragon',
    name: 'Rồng Thổ Dân Lông Vũ',
    rarity: 'rare',
    price: PET_TIER_PRICE.rare,
    image: '/pets/16-tribal-dragon.webp',
    tagline: 'Chiến binh bộ lạc mang mũ lông vũ dẫn đường qua mọi đề khó.',
    idleLines: [
      'Giương cao mũ lông chiến binh — vào thẳng Đấu Trùm săn x2.5 XP!',
      'Mỗi câu sai được sửa là một dấu chiến tích khắc lên giáp!',
      'Đừng ngại câu spot_the_error, soi kỹ từng bước sẽ thấy ngay!',
    ],
    victoryLines: [
      'HOAN HÔ CHIẾN BINH! Vũ điệu thắng trận vang dậy cả đấu trường!',
      'Chiến công lẫy lừng — bộ lạc tri thức tự hào về bạn!',
    ],
  },
  {
    id: '17-frostfire-dragon',
    name: 'Rồng Sừng Đỏ Lửa Xanh',
    rarity: 'rare',
    price: PET_TIER_PRICE.rare,
    image: '/pets/17-frostfire-dragon.webp',
    tagline: 'Ngọn lửa xanh song hành cùng cặp sừng đỏ rực đầy bản lĩnh.',
    idleLines: [
      'Lửa xanh giữ đầu tỉnh táo, sừng đỏ húc bay mọi câu đánh đố!',
      'Combo 5x rồi kìa — giữ nhịp đừng để tuột chuỗi nhé!',
      'Thử thách bản thân ở chế độ Áp Lực Phòng Thi 30s xem sao!',
    ],
    victoryLines: [
      'Lửa xanh bùng cháy! Pha bứt tốc cuối trận quá mãn nhãn!',
      'Cân bằng hoàn hảo giữa tốc độ và độ chính xác!',
    ],
  },
  {
    id: '18-clownfish-dragon',
    name: 'Rồng Cá Hề San Hô',
    rarity: 'rare',
    price: PET_TIER_PRICE.rare,
    image: '/pets/18-clownfish-dragon.webp',
    tagline: 'Linh hoạt như rồng biển sọc cam lội ngược dòng mọi bài khó.',
    idleLines: [
      'Đừng lo nếu bài đầu hơi choáng, ta cùng lội ngược dòng nào!',
      'Sức bền là chìa khóa: cứ ôn từng chương một là phủ xanh hết!',
      'Vào Kho Lỗi Sai phục thù để nhận x2 XP siêu nhanh!',
    ],
    victoryLines: [
      'Cú lội ngược dòng ngoạn mục! Đuôi vây vẫy nước ăn mừng rồi!',
      'Linh hoạt hết nấc — không bài toán nào làm khó nổi bạn!',
    ],
  },

  // ================= EPIC (5 Pet — 50.000 XP) =================
  {
    id: '07-pegasus',
    name: 'Kỳ Lân Tinh Tú',
    rarity: 'epic',
    price: PET_TIER_PRICE.epic,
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
    price: PET_TIER_PRICE.epic,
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
    id: '19-royal-amethyst-dragon',
    name: 'Rồng Hoàng Gia Vương Miện',
    rarity: 'epic',
    price: PET_TIER_PRICE.epic,
    image: '/pets/19-royal-amethyst-dragon.webp',
    tagline: 'Vương miện vàng tím biểu trưng cho phong thái thủ khoa.',
    idleLines: [
      'Vương miện chỉ dành cho người chinh phục trọn vẹn Mức 3!',
      'Hôm nay kiểm tra lại Tờ Tóm Tắt A4 một lượt trước khi ngủ nhé.',
      'Phong thái đỉnh đạc: đọc kỹ đề, chốt đáp án một lần ăn ngay!',
    ],
    victoryLines: [
      'CHÀO ĐÓN THỦ KHOA! Vương miện hoàng gia tỏa sáng rực rỡ!',
      'Đẳng cấp vượt trội — chiến thắng đẹp không một vết gợn!',
    ],
  },
  {
    id: '20-steel-armor-dragon',
    name: 'Rồng Giáp Thép Đen',
    rarity: 'epic',
    price: PET_TIER_PRICE.epic,
    image: '/pets/20-steel-armor-dragon.webp',
    tagline: 'Áo giáp thép bất khả xâm phạm bảo vệ trọn 3 Khiên Đấu Trùm.',
    idleLines: [
      'Khoác giáp thép lên và bước vào Đấu Trùm Cuối Kì thôi nào!',
      'Kỷ luật thép: không đoán mò khi chưa kiểm tra điều kiện biên!',
      'Combo cao liên tiếp sẽ tạo sát thương chí mạng xuyên giáp Boss!',
    ],
    victoryLines: [
      'GIÁP THÉP BẤT BẠI! Nghiền nát toàn bộ đề khó không sứt một khiên!',
      'Sức mạnh kỷ luật tuyệt đối đã đem về chiến thắng áp đảo!',
    ],
  },
  {
    id: '21-coral-reef-dragon',
    name: 'Rồng Rạn San Hô Biển',
    rarity: 'epic',
    price: PET_TIER_PRICE.epic,
    image: '/pets/21-coral-reef-dragon.webp',
    tagline: 'Nuôi dưỡng hệ sinh thái kiến thức vững chắc qua từng chương.',
    idleLines: [
      'Từng nhánh san hô là một chương bạn đã nắm gọn trong lòng bàn tay.',
      'Kết hợp trộn nhiều chương ở Sảnh Đấu để rèn tư duy liên môn!',
      'Độ bền trí nhớ đến từ những vòng lặp lại ngắt quãng SRS đều đặn.',
    ],
    victoryLines: [
      'ĐẠI DƯƠNG TRI THỨC RỰC SÁNG! Cả rạn san hô đang nhảy múa mừng bạn!',
      'Kiến thức kết nối mạch lạc — thắng lợi giòn giã!',
    ],
  },

  // ================= LEGENDARY (4 Pet — 110.000 XP) =================
  {
    id: '09-celestial-dragon',
    name: 'Thiên Long Ngọc Lục Bảo',
    rarity: 'legendary',
    price: PET_TIER_PRICE.legendary,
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
    price: PET_TIER_PRICE.legendary,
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
  {
    id: '22-tidal-wave-dragon',
    name: 'Rồng Hải Triều Sóng Biển',
    rarity: 'legendary',
    price: PET_TIER_PRICE.legendary,
    image: '/pets/22-tidal-wave-dragon.webp',
    tagline: 'Cưỡi ngọn sóng thần cuốn phăng mọi đề thi cuối kì khốc liệt.',
    idleLines: [
      'Đôi cánh sóng thần đã sẵn sàng — cuốn sạch mọi chương yếu nào!',
      'Bình tĩnh trước bão đề thi như mặt biển sâu, chính xác tuyệt đối!',
      'Chinh phục Đấu Trùm x2.5 XP để vươn tới đỉnh cao Huyền thoại!',
    ],
    victoryLines: [
      'SÓNG THẦN HẢI TRIỀU! Cuốn bay toàn bộ đề thi với điểm số áp đảo!',
      'Uy nghi chúa tể biển sâu — chiến thắng vang dội bậc Huyền thoại!',
    ],
  },
  {
    id: '23-inferno-lava-dragon',
    name: 'Rồng Nham Thạch Hỏa Ngục',
    rarity: 'legendary',
    price: PET_TIER_PRICE.legendary,
    image: '/pets/23-inferno-lava-dragon.webp',
    tagline: 'Chúa tể dung nham rực cháy — sức mạnh tối thượng chạm đỉnh A+.',
    idleLines: [
      'Dung nham đang sôi sục — sẵn sàng phá kỷ lục 60 Giây Cấp Tốc chưa?',
      'Không có câu bẫy Mức 3 nào chịu nổi sức nóng của chuỗi Combo x5!',
      'Cày tới cùng, thi là đỗ thủ khoa — ta luôn đứng sau tiếp lửa!',
    ],
    victoryLines: [
      'DUNG NHAM BÙNG NỔ! Chiến thắng rực lửa nhất lịch sử Đấu Trường!',
      'Uy quyền Hỏa Long tối thượng — không đối thủ nào cản nổi bước bạn!',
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

import { getPetById, PET_CATALOG, type PetDefinition } from '@/data/pets';
import type {
  ArenaMode,
  DifficultyTier,
  PetBondRecord,
  PetRole,
  QuestionType,
  UserStatsRecord,
} from '@/types/arena';

export type BondTierIndex = 0 | 1 | 2 | 3;

export interface PetRoleMeta {
  label: string;
  shortLabel: string;
  specialtyDesc: string;
  badgeClass: string;
  accentHex: string;
  icon: 'zap' | 'brain' | 'shield' | 'skull' | 'crown';
}

export const PET_ROLE_META: Record<PetRole, PetRoleMeta> = {
  speed: {
    label: 'Phản Xạ & Tốc Độ',
    shortLabel: 'Tốc Độ',
    specialtyDesc: '60s Blitz, Sinh Tồn 90s & Combo x3+',
    badgeClass: 'border-[#18181B] bg-[#FEF3C7] text-[#B45309]',
    accentHex: '#F59E0B',
    icon: 'zap',
  },
  essence: {
    label: 'Soi Bẫy & Bản Chất',
    shortLabel: 'Bản Chất',
    specialtyDesc: 'Đấu Trường, Thi Thử, Mức 3 & Tìm lỗi sai',
    badgeClass: 'border-[#18181B] bg-[#DBEAFE] text-[#1D4ED8]',
    accentHex: '#2563EB',
    icon: 'brain',
  },
  resilience: {
    label: 'Phục Thù & Bền Bỉ',
    shortLabel: 'Bền Bỉ',
    specialtyDesc: 'Kho Lỗi Sai, SRS, Flashcard & Pomodoro',
    badgeClass: 'border-[#18181B] bg-[#D1FAE5] text-[#065F46]',
    accentHex: '#10B981',
    icon: 'shield',
  },
  boss_slayer: {
    label: 'Săn Trùm Cuối Kì',
    shortLabel: 'Săn Trùm',
    specialtyDesc: 'Đấu Trùm Cuối Kì (/boss)',
    badgeClass: 'border-[#18181B] bg-[#FFE4E6] text-[#BE123C]',
    accentHex: '#F43F5E',
    icon: 'skull',
  },
  all_rounder: {
    label: 'Toàn Năng Thủ Khoa',
    shortLabel: 'Toàn Năng',
    specialtyDesc: 'Cộng đều mọi chế độ ôn thi',
    badgeClass: 'border-[#18181B] bg-[#F3E8FF] text-[#7E22CE]',
    accentHex: '#A855F7',
    icon: 'crown',
  },
};

export const PET_ROLE_ORDER: PetRole[] = [
  'speed',
  'essence',
  'resilience',
  'boss_slayer',
  'all_rounder',
];

export function getPetBasePerkPct(pet: Pick<PetDefinition, 'role' | 'rarity'>): {
  specialtyPct: number;
  offSpecialtyPct: number;
} {
  if (pet.role === 'all_rounder') {
    if (pet.rarity === 'legendary') return { specialtyPct: 26, offSpecialtyPct: 26 };
    if (pet.rarity === 'epic') return { specialtyPct: 18, offSpecialtyPct: 18 };
    if (pet.rarity === 'rare') return { specialtyPct: 10, offSpecialtyPct: 10 };
    return { specialtyPct: 6, offSpecialtyPct: 6 };
  }
  if (pet.rarity === 'legendary') return { specialtyPct: 30, offSpecialtyPct: 8 };
  if (pet.rarity === 'epic') return { specialtyPct: 22, offSpecialtyPct: 6 };
  if (pet.rarity === 'rare') return { specialtyPct: 15, offSpecialtyPct: 4 };
  return { specialtyPct: 10, offSpecialtyPct: 3 };
}

export interface CollectionMilestone {
  count: number;
  bonusPct: number;
  label: string;
}

export const COLLECTION_MILESTONES: CollectionMilestone[] = [
  { count: 3, bonusPct: 5, label: 'Khởi Đầu Sưu Tầm' },
  { count: 8, bonusPct: 10, label: 'Đội Hình Đa Hệ' },
  { count: 15, bonusPct: 15, label: 'Nhà Sưu Tầm Tinh Anh' },
  { count: 23, bonusPct: 25, label: 'Bậc Thầy Sưu Tầm' },
];

export interface CollectionBonusInfo {
  ownedCount: number;
  totalCatalog: number;
  bonusPct: number;
  currentMilestone: CollectionMilestone | null;
  nextMilestone: CollectionMilestone | null;
  remainingToNext: number;
  milestones: CollectionMilestone[];
}

const VALID_PET_ID_SET = new Set(PET_CATALOG.map((p) => p.id));

export function getCollectionBonusInfo(
  ownedPetIds: string[] | undefined
): CollectionBonusInfo {
  const uniqueOwned = new Set<string>();
  for (const id of ownedPetIds ?? []) {
    if (VALID_PET_ID_SET.has(id)) {
      uniqueOwned.add(id);
    }
  }
  const ownedCount = uniqueOwned.size;
  const totalCatalog = PET_CATALOG.length;

  let currentMilestone: CollectionMilestone | null = null;
  let nextMilestone: CollectionMilestone | null = null;

  for (const ms of COLLECTION_MILESTONES) {
    if (ownedCount >= ms.count) {
      currentMilestone = ms;
    } else if (!nextMilestone) {
      nextMilestone = ms;
    }
  }

  return {
    ownedCount,
    totalCatalog,
    bonusPct: currentMilestone?.bonusPct ?? 0,
    currentMilestone,
    nextMilestone,
    remainingToNext: nextMilestone ? Math.max(0, nextMilestone.count - ownedCount) : 0,
    milestones: COLLECTION_MILESTONES,
  };
}

export interface BondTierMeta {
  tier: BondTierIndex;
  minPoints: number;
  nextPoints: number | null;
  label: string;
  shortLabel: string;
  extraPerkPct: number;
  rewardHint: string;
}

export const BOND_TIERS: BondTierMeta[] = [
  {
    tier: 0,
    minPoints: 0,
    nextPoints: 30,
    label: 'Mới Quen',
    shortLabel: 'Mới Quen',
    extraPerkPct: 0,
    rewardHint: 'Đạt 30 ♥ mở Đọc Vị Ngữ Cảnh Sâu',
  },
  {
    tier: 1,
    minPoints: 30,
    nextPoints: 120,
    label: 'Bạn Cày Đêm',
    shortLabel: 'Bạn Cày Đêm',
    extraPerkPct: 0,
    rewardHint: 'Đạt 120 ♥ mở +5% Nội tại riêng',
  },
  {
    tier: 2,
    minPoints: 120,
    nextPoints: 300,
    label: 'Cạ Cứng Phòng Thi',
    shortLabel: 'Cạ Cứng',
    extraPerkPct: 5,
    rewardHint: 'Đạt 300 ♥ mở Hào quang & Thoại Tri Kỷ A+',
  },
  {
    tier: 3,
    minPoints: 300,
    nextPoints: null,
    label: 'Tri Kỷ A+',
    shortLabel: 'Tri Kỷ A+',
    extraPerkPct: 5,
    rewardHint: 'Đã chạm đỉnh · +5% Nội tại & Hào quang Tri Kỷ',
  },
];

export function resolveBondTier(points: number): BondTierMeta {
  const safePoints = Math.max(0, Math.floor(Number.isFinite(points) ? points : 0));
  if (safePoints >= 300) return BOND_TIERS[3];
  if (safePoints >= 120) return BOND_TIERS[2];
  if (safePoints >= 30) return BOND_TIERS[1];
  return BOND_TIERS[0];
}

export interface PetBondInfo {
  points: number;
  tier: BondTierIndex;
  tierMeta: BondTierMeta;
  nextTierMeta: BondTierMeta | null;
  progressPct: number;
  pointsToNext: number;
  canPatToday: boolean;
  sessionsTogether: number;
  lastPatDate?: string;
}

export function getPetBondInfo(
  stats: Pick<UserStatsRecord, 'petBonds'> | undefined,
  petId: string | null | undefined,
  todayIso: string | null = null
): PetBondInfo {
  const record = petId ? stats?.petBonds?.[petId] : undefined;
  const points = Math.max(0, Math.floor(record?.points ?? 0));
  const tierMeta = resolveBondTier(points);
  const nextTierMeta =
    tierMeta.tier < 3 ? BOND_TIERS[(tierMeta.tier + 1) as BondTierIndex] : null;

  let progressPct = 100;
  let pointsToNext = 0;
  if (tierMeta.nextPoints !== null) {
    const span = Math.max(1, tierMeta.nextPoints - tierMeta.minPoints);
    progressPct = Math.max(
      0,
      Math.min(100, Math.round(((points - tierMeta.minPoints) / span) * 100))
    );
    pointsToNext = Math.max(0, tierMeta.nextPoints - points);
  }

  return {
    points,
    tier: tierMeta.tier,
    tierMeta,
    nextTierMeta,
    progressPct,
    pointsToNext,
    canPatToday: todayIso !== null ? record?.lastPatDate !== todayIso : false,
    sessionsTogether: Math.max(0, Math.floor(record?.sessionsTogether ?? 0)),
    lastPatDate: record?.lastPatDate,
  };
}

export function applyBondDeltaToStats(
  stats: Pick<UserStatsRecord, 'equippedPetId' | 'petBonds'>,
  deltaPoints: number,
  options?: {
    incrementSession?: boolean;
    now?: number;
    markPatDate?: string;
  }
): {
  nextPetBonds: Record<string, PetBondRecord>;
  prevTier: BondTierIndex;
  nextTier: BondTierIndex;
  leveledUp: boolean;
  nextTierLabel: string | null;
  newPoints: number;
  bondDelta: number;
} {
  const existingBonds = stats.petBonds ?? {};
  const equippedId = stats.equippedPetId;

  if (!equippedId || !VALID_PET_ID_SET.has(equippedId)) {
    return {
      nextPetBonds: { ...existingBonds },
      prevTier: 0,
      nextTier: 0,
      leveledUp: false,
      nextTierLabel: null,
      newPoints: 0,
      bondDelta: 0,
    };
  }

  const now = options?.now ?? Date.now();
  const safeDelta = Math.max(0, Math.floor(deltaPoints));
  const current = existingBonds[equippedId] ?? {
    points: 0,
    sessionsTogether: 0,
    updatedAt: now,
  };

  const prevTierMeta = resolveBondTier(current.points);
  const newPoints = Math.max(0, Math.floor(current.points + safeDelta));
  const nextTierMeta = resolveBondTier(newPoints);
  const leveledUp = nextTierMeta.tier > prevTierMeta.tier;

  const updatedRecord: PetBondRecord = {
    points: newPoints,
    sessionsTogether:
      current.sessionsTogether + (options?.incrementSession ? 1 : 0),
    lastPatDate: options?.markPatDate ?? current.lastPatDate,
    updatedAt: now,
  };

  return {
    nextPetBonds: {
      ...existingBonds,
      [equippedId]: updatedRecord,
    },
    prevTier: prevTierMeta.tier,
    nextTier: nextTierMeta.tier,
    leveledUp,
    nextTierLabel: leveledUp ? nextTierMeta.label : null,
    newPoints,
    bondDelta: safeDelta,
  };
}

export function mergePetBonds(
  local: Record<string, PetBondRecord> | undefined,
  remote: Record<string, PetBondRecord> | undefined
): Record<string, PetBondRecord> {
  const keys = new Set([
    ...Object.keys(local ?? {}),
    ...Object.keys(remote ?? {}),
  ]);
  const merged: Record<string, PetBondRecord> = {};

  for (const key of keys) {
    const l = local?.[key];
    const r = remote?.[key];
    if (l && !r) {
      merged[key] = l;
      continue;
    }
    if (!l && r) {
      merged[key] = r;
      continue;
    }
    if (!l || !r) continue;

    const latestPatDate =
      l.lastPatDate && r.lastPatDate
        ? l.lastPatDate >= r.lastPatDate
          ? l.lastPatDate
          : r.lastPatDate
        : (l.lastPatDate ?? r.lastPatDate);

    merged[key] = {
      points: Math.max(l.points ?? 0, r.points ?? 0),
      sessionsTogether: Math.max(
        l.sessionsTogether ?? 0,
        r.sessionsTogether ?? 0
      ),
      lastPatDate: latestPatDate,
      updatedAt: Math.max(l.updatedAt ?? 0, r.updatedAt ?? 0),
    };
  }

  return merged;
}

export interface PetBonusActivityContext {
  activity:
    | 'attempt'
    | 'flashcard'
    | 'pomodoro'
    | 'boss_victory'
    | 'mock_honors';
  mode?: ArenaMode;
  isMistakeOrSrs?: boolean;
  difficulty?: DifficultyTier;
  questionType?: QuestionType;
  isFeynmanCheck?: boolean;
  combo?: number;
}

export function doesPetSpecialtyMatch(
  role: PetRole,
  context: PetBonusActivityContext
): boolean {
  switch (role) {
    case 'speed':
      return (
        context.mode === 'blitz' ||
        context.mode === 'sudden_death' ||
        (context.combo ?? 0) >= 3
      );
    case 'essence':
      return (
        context.mode === 'standard' ||
        context.mode === 'mock_exam' ||
        context.difficulty === 3 ||
        context.questionType === 'spot_the_error' ||
        Boolean(context.isFeynmanCheck)
      );
    case 'resilience':
      return (
        context.mode === 'redemption' ||
        Boolean(context.isMistakeOrSrs) ||
        context.activity === 'flashcard' ||
        context.activity === 'pomodoro'
      );
    case 'boss_slayer':
      return context.mode === 'boss' || context.activity === 'boss_victory';
    case 'all_rounder':
      return true;
  }
}

export interface ComputedPetBonus {
  totalBonusPct: number;
  petBonusPct: number;
  bondExtraPct: number;
  collectionBonusPct: number;
  isSpecialtyMatch: boolean;
  multiplier: number;
  petName: string | null;
  apply: (baseXp: number) => { finalXp: number; bonusXp: number };
}

export function computePetAndCollectionBonus(
  stats: Pick<UserStatsRecord, 'ownedPetIds' | 'equippedPetId' | 'petBonds'> | undefined,
  context: PetBonusActivityContext
): ComputedPetBonus {
  const collection = getCollectionBonusInfo(stats?.ownedPetIds);
  const pet = getPetById(stats?.equippedPetId);

  let petBonusPct = 0;
  let bondExtraPct = 0;
  let isSpecialtyMatch = false;

  if (pet) {
    const base = getPetBasePerkPct(pet);
    isSpecialtyMatch = doesPetSpecialtyMatch(pet.role, context);
    const bondMeta = resolveBondTier(stats?.petBonds?.[pet.id]?.points ?? 0);
    bondExtraPct = bondMeta.extraPerkPct;
    petBonusPct =
      (isSpecialtyMatch ? base.specialtyPct : base.offSpecialtyPct) +
      bondExtraPct;
  }

  const totalBonusPct = petBonusPct + collection.bonusPct;
  const multiplier = 1 + totalBonusPct / 100;

  return {
    totalBonusPct,
    petBonusPct,
    bondExtraPct,
    collectionBonusPct: collection.bonusPct,
    isSpecialtyMatch,
    multiplier,
    petName: pet?.name ?? null,
    apply: (baseXp: number) => {
      const safeBase = Math.max(0, Math.round(baseXp));
      if (safeBase <= 0 || totalBonusPct <= 0) {
        return { finalXp: safeBase, bonusXp: 0 };
      }
      const finalXp = Math.round(safeBase * multiplier);
      return {
        finalXp,
        bonusXp: Math.max(0, finalXp - safeBase),
      };
    },
  };
}

export interface PetSpeechQuickAction {
  label: string;
  href: string;
}

export interface ContextualPetSpeech {
  text: string;
  moodTag?: string;
  quickAction?: PetSpeechQuickAction;
}

export interface ContextualStudySnapshot {
  courseName?: string;
  weakestTopic?: { id: string; title: string; masteryScore: number } | null;
  activeMistakeCount?: number;
  daysUntilExam?: number | null;
  dailyStreak?: number;
}

function formatShortClock(secondsLeft: number): string {
  const safe = Math.max(0, Math.floor(secondsLeft));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getRoleInvite(role: PetRole): ContextualPetSpeech {
  switch (role) {
    case 'speed':
      return {
        text: 'Đang đúng hệ Tốc Độ rồi — làm một vòng 60s Blitz lấy trọn thưởng XP nhé!',
        quickAction: { label: 'Chơi 60s Blitz →', href: '/arena?mode=blitz' },
      };
    case 'essence':
      return {
        text: 'Hệ Soi Bẫy sẵn sàng! Vào Đấu Trường Bản Chất hốt trọn bonus XP nào.',
        quickAction: { label: 'Vào Sảnh Đấu →', href: '/lobby' },
      };
    case 'resilience':
      return {
        text: 'Hệ Bền Bỉ đây — lật nhanh Flashcard hoặc ôn SRS đều đang được cộng thêm XP!',
        quickAction: { label: 'Lật Flashcard →', href: '/flashcards' },
      };
    case 'boss_slayer':
      return {
        text: 'Vào Đấu Trùm Cuối Kì cùng mình ngay — đúng hệ Săn Trùm cộng cực đã XP!',
        quickAction: { label: 'Thách đấu Boss →', href: '/boss' },
      };
    case 'all_rounder':
      return {
        text: 'Toàn Năng mọi mặt trận! Thử 1 đề Thi Thử thang 10 để chốt phong độ nhé.',
        quickAction: { label: 'Mở Thi Thử →', href: '/mock-exam' },
      };
  }
}

export function buildContextualPetSpeech(params: {
  pet: PetDefinition;
  bondTier: BondTierIndex;
  isSleepy: boolean;
  pomodoro: {
    isRunning: boolean;
    phase: 'focus' | 'break';
    secondsLeft: number;
  };
  studyContext: ContextualStudySnapshot;
  cycleIndex: number;
}): ContextualPetSpeech {
  const { pet, bondTier, isSleepy, pomodoro, studyContext, cycleIndex } = params;

  // 1. Live Pomodoro Focus
  if (pomodoro.isRunning && pomodoro.phase === 'focus') {
    const focusLines = [
      'Suỵt... Mình đeo tai nghe ngồi canh giờ cùng bạn rồi. Tập trung hết tốc lực nhé!',
      'Đang trong nhịp Focus 25p — tắt thông báo, giải dứt điểm từng câu một thôi!',
      'Xong phiên này tụi mình nhận +50 XP (có bonus pet!) và +15 ♥ Gắn Kết!',
    ];
    return {
      text: focusLines[Math.abs(cycleIndex) % focusLines.length],
      moodTag: `🎧 Đang cày 25p · ${formatShortClock(pomodoro.secondsLeft)}`,
    };
  }

  // 2. Live Pomodoro Break
  if (pomodoro.isRunning && pomodoro.phase === 'break') {
    return {
      text: 'Nghỉ 5 phút thôi: vươn vai, uống ngụm nước, chớp mắt xa màn hình chút nhé!',
      moodTag: `☕ Nghỉ 5p · ${formatShortClock(pomodoro.secondsLeft)}`,
    };
  }

  // 3. Sleepy (>48h idle)
  if (isSleepy) {
    return {
      text: '2 ngày chưa ôn rồi, công thức sắp bay màu đó... Làm nhanh 1 vòng Blitz khởi động đi!',
      moodTag: 'Zzz...',
      quickAction: { label: 'Chơi 60s Blitz →', href: '/arena?mode=blitz' },
    };
  }

  // 4. Contextual study snapshot pool
  const deepCandidates: ContextualPetSpeech[] = [];

  if (studyContext.weakestTopic && studyContext.weakestTopic.masteryScore < 65) {
    const { id, title, masteryScore } = studyContext.weakestTopic;
    deepCandidates.push({
      text: `Chương "${title}" mới ${masteryScore}% kìa — vào làm 1 vòng 60s Blitz chốt bản chất gỡ điểm thôi!`,
      quickAction: {
        label: 'Blitz chương yếu →',
        href: `/arena?mode=blitz&topic=${encodeURIComponent(id)}`,
      },
    });
  }

  if ((studyContext.activeMistakeCount ?? 0) >= 1) {
    const count = studyContext.activeMistakeCount ?? 0;
    deepCandidates.push({
      text: `Còn ${count} câu chưa phục thù trong Kho Lỗi Sai — dọn cùng mình ăn x2 XP nào!`,
      quickAction: { label: 'Dọn Kho Lỗi Sai →', href: '/vault' },
    });
  }

  if (
    studyContext.daysUntilExam !== null &&
    studyContext.daysUntilExam !== undefined &&
    studyContext.daysUntilExam >= 0 &&
    studyContext.daysUntilExam <= 7
  ) {
    const subjectLabel = studyContext.courseName
      ? ` ${studyContext.courseName}`
      : '';
    const dayPhrase =
      studyContext.daysUntilExam === 0
        ? `Hôm nay thi${subjectLabel} rồi`
        : `Còn ${studyContext.daysUntilExam} ngày nữa thi${subjectLabel}`;
    deepCandidates.push({
      text: `${dayPhrase}, lật nhanh 1 lượt Flashcard hoặc Tờ A4 cho chắc công thức nhé!`,
      quickAction: { label: 'Lật Flashcard →', href: '/flashcards' },
    });
  }

  if ((studyContext.dailyStreak ?? 0) >= 3) {
    deepCandidates.push({
      text: `Chuỗi học ${studyContext.dailyStreak} ngày liền rồi — đừng đứt nhịp hôm nay, quá đỉnh!`,
    });
  }

  deepCandidates.push(getRoleInvite(pet.role));

  // Bond Tier 0: keep idle lines primary with 1 light situational nudge (no deep chapter CTA spam yet)
  if (bondTier === 0) {
    const lightPool: ContextualPetSpeech[] = [
      ...pet.idleLines.map((text) => ({ text })),
    ];
    if (deepCandidates.length > 0) {
      const nudge = deepCandidates[0];
      lightPool.push({ text: nudge.text });
    }
    return lightPool[Math.abs(cycleIndex) % lightPool.length];
  }

  // Bond Tier 1+: prioritize rich contextual speech + 1-tap quickAction CTA
  const richPool: ContextualPetSpeech[] = [...deepCandidates];
  if (bondTier >= 3 && pet.soulmateLines.length > 0) {
    richPool.unshift(
      ...pet.soulmateLines.map((text) => ({
        text,
        moodTag: '♥ Tri Kỷ A+',
      }))
    );
  }
  richPool.push(...pet.idleLines.map((text) => ({ text })));

  return richPool[Math.abs(cycleIndex) % richPool.length];
}
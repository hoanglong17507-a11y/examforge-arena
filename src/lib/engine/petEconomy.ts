import { getPetById } from '@/data/pets';
import { scheduleBackgroundCloudSync } from '@/lib/cloud/syncEngine';
import { db, ensureUserStats } from '@/lib/db/dexie';
import type { ArenaMode, UserStatsRecord } from '@/types/arena';

export type XpBalanceReason =
  | 'boss_x2_5'
  | 'srs_x2'
  | 'farm_dampened'
  | 'standard';

export function formatXpRewardBadge(
  xpEarned: number,
  reason: XpBalanceReason
): string | null {
  if (xpEarned <= 0) return null;
  if (reason === 'boss_x2_5') return `+${xpEarned} XP (x2.5 Boss)`;
  if (reason === 'srs_x2') return `+${xpEarned} XP (x2 SRS)`;
  if (reason === 'farm_dampened') return `+${xpEarned} XP (câu lặp)`;
  return `+${xpEarned} XP`;
}

export function getEffectiveSpendableXp(
  stats: Pick<UserStatsRecord, 'totalXp' | 'spendableXp'> | undefined
): number {
  if (!stats) return 0;
  return Math.max(0, stats.spendableXp ?? stats.totalXp ?? 0);
}

/**
 * Định dạng XP gọn cho thanh header Mobile (< lg) để không tràn chiều ngang 390px.
 */
export function formatCompactXp(xp: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(xp) ? xp : 0));
  if (safe < 10_000) {
    return safe.toLocaleString('vi-VN');
  }
  if (safe < 100_000) {
    const compact = (safe / 1000).toFixed(1).replace(/\.0$/, '').replace('.', ',');
    return `${compact}k`;
  }
  return `${Math.floor(safe / 1000)}k`;
}

/**
 * Cân bằng kinh tế XP chống farm câu dễ:
 * - Đấu Trùm (/boss): thưởng x2.5 XP.
 * - Kho Lỗi Sai (Phục thù) hoặc Ôn SRS (câu có bản ghi mistake chưa cleared): thưởng x2 XP.
 * - Cày lặp lại câu đã làm đúng nhiều lần ở chế độ thường: giảm dần hệ số (0.7x -> 0.5x -> 0.2x).
 */
export function calculateBalancedXpGain(params: {
  rawPoints: number;
  mode: ArenaMode;
  isMistakeOrSrs: boolean;
  recentCorrectCountForQuestion: number;
  topicMasteryScore: number;
}): { xpEarned: number; multiplierApplied: number; reason: XpBalanceReason } {
  const {
    rawPoints,
    mode,
    isMistakeOrSrs,
    recentCorrectCountForQuestion,
    topicMasteryScore,
  } = params;

  if (rawPoints <= 0) {
    return { xpEarned: 0, multiplierApplied: 1, reason: 'standard' };
  }

  if (mode === 'boss') {
    return {
      xpEarned: Math.round(rawPoints * 2.5),
      multiplierApplied: 2.5,
      reason: 'boss_x2_5',
    };
  }

  if (mode === 'redemption' || isMistakeOrSrs) {
    return {
      xpEarned: Math.round(rawPoints * 2),
      multiplierApplied: 2,
      reason: 'srs_x2',
    };
  }

  if (recentCorrectCountForQuestion >= 3) {
    return {
      xpEarned: Math.max(10, Math.round(rawPoints * 0.2)),
      multiplierApplied: 0.2,
      reason: 'farm_dampened',
    };
  }

  if (recentCorrectCountForQuestion === 2) {
    return {
      xpEarned: Math.max(15, Math.round(rawPoints * 0.5)),
      multiplierApplied: 0.5,
      reason: 'farm_dampened',
    };
  }

  if (recentCorrectCountForQuestion === 1 && topicMasteryScore >= 85) {
    return {
      xpEarned: Math.max(20, Math.round(rawPoints * 0.7)),
      multiplierApplied: 0.7,
      reason: 'farm_dampened',
    };
  }

  return {
    xpEarned: Math.round(rawPoints),
    multiplierApplied: 1,
    reason: 'standard',
  };
}

export async function buyPet(petId: string): Promise<{
  ok: boolean;
  error?: string;
  stats?: UserStatsRecord;
}> {
  const pet = getPetById(petId);
  if (!pet) {
    return { ok: false, error: 'Không tìm thấy thú cưng này.' };
  }

  await ensureUserStats();
  let result: { ok: boolean; error?: string; stats?: UserStatsRecord } = {
    ok: false,
  };

  await db.transaction('rw', db.userStats, async () => {
    const stats = await db.userStats.get('singleton');
    if (!stats) {
      result = { ok: false, error: 'Không tải được dữ liệu người chơi.' };
      return;
    }

    const owned = stats.ownedPetIds ?? [];
    if (owned.includes(pet.id)) {
      result = { ok: false, error: 'Bạn đã sở hữu pet này rồi.', stats };
      return;
    }

    const availableXp = getEffectiveSpendableXp(stats);
    if (availableXp < pet.price) {
      result = {
        ok: false,
        error: `Còn thiếu ${pet.price - availableXp} XP để mở khóa ${pet.name}.`,
        stats,
      };
      return;
    }

    const nextOwned = [...owned, pet.id];
    const nextStats: UserStatsRecord = {
      ...stats,
      spendableXp: availableXp - pet.price,
      ownedPetIds: nextOwned,
      equippedPetId: stats.equippedPetId ?? pet.id,
      updatedAt: Date.now(),
    };

    await db.userStats.put(nextStats);
    result = { ok: true, stats: nextStats };
  });

  if (result.ok) {
    scheduleBackgroundCloudSync();
  }
  return result;
}

export async function equipPet(
  petId: string | null
): Promise<{ ok: boolean; error?: string }> {
  await ensureUserStats();
  const stats = await db.userStats.get('singleton');
  if (!stats) {
    return { ok: false, error: 'Không tìm thấy hồ sơ người chơi.' };
  }

  const owned = stats.ownedPetIds ?? [];
  if (petId !== null && !owned.includes(petId)) {
    return { ok: false, error: 'Bạn chưa sở hữu pet này.' };
  }

  await db.userStats.update('singleton', {
    equippedPetId: petId,
    updatedAt: Date.now(),
  });
  scheduleBackgroundCloudSync();
  return { ok: true };
}

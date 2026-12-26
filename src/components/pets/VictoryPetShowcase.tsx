'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { db } from '@/lib/db/dexie';
import { useSafeLiveQuery } from '@/lib/db/hooks';
import {
  getNextUnownedPetGoal,
  getPetById,
  PET_CATALOG,
  PET_RARITY_META,
} from '@/data/pets';
import { getPetBondInfo } from '@/lib/engine/petDepth';
import { getEffectiveSpendableXp } from '@/lib/engine/petEconomy';
import { PetAvatarStage } from '@/components/pets/PetAvatarStage';
import { launchPetCelebrationConfetti } from '@/components/pets/petConfetti';
import { Heart, Flame, ShoppingBag, Sparkles, Zap } from 'lucide-react';

export function VictoryPetShowcase({
  suppressConfetti = false,
  bondEarned = 0,
  bondLeveledUpTo = null,
  bonusXpContributed = 0,
  contextHeadline,
}: {
  suppressConfetti?: boolean;
  bondEarned?: number;
  bondLeveledUpTo?: string | null;
  bonusXpContributed?: number;
  contextHeadline?: string;
} = {}) {
  const userStats = useSafeLiveQuery(
    () => db.userStats.get('singleton'),
    [],
    undefined
  );

  const [lineIdx, setLineIdx] = useState(0);
  const equippedPet = getPetById(userStats?.equippedPetId);
  const spendableXp = getEffectiveSpendableXp(userStats);
  const ownedIds = userStats?.ownedPetIds ?? [];
  const nextGoal = getNextUnownedPetGoal(ownedIds, spendableXp);

  const rarityAccent = equippedPet
    ? PET_RARITY_META[equippedPet.rarity].hex
    : null;

  useEffect(() => {
    if (suppressConfetti || !rarityAccent) return;
    return launchPetCelebrationConfetti(rarityAccent);
  }, [rarityAccent, suppressConfetti]);

  if (!equippedPet) {
    return (
      <div
        data-testid="victory-pet-invite"
        className="flex flex-col items-center justify-between gap-3 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4 text-left shadow-tactile-sm sm:flex-row"
      >
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#FEF3C7] px-2.5 py-0.5 text-[10px] font-black text-[#854D0E]">
            <Sparkles className="h-3 w-3" />
            Chưa trang bị Pet ăn mừng
          </div>
          <p className="text-xs font-bold text-[#18181B]">
            Bạn đang có{' '}
            <span className="font-mono text-[#EA580C]">
              {spendableXp.toLocaleString('vi-VN')} XP
            </span>
            {nextGoal
              ? nextGoal.missingXp === 0
                ? ` — đủ rước ${nextGoal.nextPet.name} ngay!`
                : ` · còn thiếu ${nextGoal.missingXp.toLocaleString('vi-VN')} XP để rước ${nextGoal.nextPet.name}.`
              : '.'}
          </p>
        </div>

        <Link
          href="/shop"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#FFBE0B] px-3.5 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm transition hover:brightness-105"
        >
          <ShoppingBag className="h-3.5 w-3.5" />
          Ghé Cửa Hàng Pet
        </Link>
      </div>
    );
  }

  const meta = PET_RARITY_META[equippedPet.rarity];
  const bondInfo = getPetBondInfo(userStats, equippedPet.id, null);
  const victoryPool =
    bondInfo.tier >= 3 && equippedPet.soulmateLines.length > 0
      ? [...equippedPet.soulmateLines, ...equippedPet.victoryLines]
      : equippedPet.victoryLines;
  const victoryLine =
    victoryPool[lineIdx % victoryPool.length] ?? equippedPet.tagline;
  const progressPct = nextGoal
    ? Math.min(100, Math.round((spendableXp / nextGoal.nextPet.price) * 100))
    : 100;

  return (
    <div
      data-testid="victory-pet-showcase"
      style={{
        borderColor: meta.hex,
        backgroundImage: `radial-gradient(circle at 20% 25%, ${meta.hex}24, transparent 60%)`,
      }}
      className="rounded-3xl border-[3px] bg-[#0F172A] p-4 text-left text-white shadow-tactile"
    >
      <div className="flex flex-col items-center gap-4 sm:flex-row">
        <PetAvatarStage
          pet={equippedPet}
          size="lg"
          bondTier={bondInfo.tier}
          celebrating
          interactive
          onInteract={() => setLineIdx((i) => i + 1)}
          className="shrink-0"
        />

        <div className="min-w-0 flex-1 space-y-2.5 text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FFBE0B] px-2.5 py-0.5 text-[10px] font-black text-[#18181B]">
              <Sparkles className="h-3 w-3" />
              {contextHeadline ?? 'ĂN MỪNG CHIẾN THẮNG!'}
            </span>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black ${meta.badgeClass}`}
            >
              {meta.label}
            </span>
            {bondEarned > 0 ? (
              <span
                data-testid="victory-bond-pill"
                className="inline-flex items-center gap-1 rounded-full border border-[#FB7185]/60 bg-[#FB7185]/25 px-2.5 py-0.5 text-[10px] font-black text-[#FFE4E6]"
              >
                <Heart className="h-3 w-3 fill-current text-[#FB7185]" />+
                {bondEarned} Gắn kết
              </span>
            ) : null}
            {bonusXpContributed > 0 ? (
              <span
                data-testid="victory-bonus-xp-pill"
                className="inline-flex items-center gap-1 rounded-full border border-[#FDE047]/50 bg-[#FDE047]/15 px-2.5 py-0.5 text-[10px] font-black text-[#FDE047]"
              >
                <Zap className="h-3 w-3" />
                Pet &amp; BST +{bonusXpContributed.toLocaleString('vi-VN')} XP
              </span>
            ) : null}
          </div>

          {bondLeveledUpTo ? (
            <div className="inline-flex items-center gap-1 rounded-xl border border-[#FB7185] bg-[#FB7185]/20 px-3 py-1 text-[11px] font-black text-[#FFE4E6]">
              🎉 Gắn kết thăng bậc: {bondLeveledUpTo}!
            </div>
          ) : null}

          <div className="text-base font-black text-white">
            {equippedPet.name}
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-slate-100">
            &ldquo;{victoryLine}&rdquo;
            <span className="ml-2 text-[10px] font-bold text-slate-400">
              (Chạm pet để ăn mừng thêm)
            </span>
          </div>

          {nextGoal ? (
            <div className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1 text-[#FDE047]">
                  <Flame className="h-3.5 w-3.5 fill-current text-[#EA580C]" />
                  {nextGoal.missingXp === 0
                    ? `Đã đủ XP rước ${nextGoal.nextPet.name}!`
                    : `Còn thiếu ${nextGoal.missingXp.toLocaleString('vi-VN')} XP nữa để rước ${nextGoal.nextPet.name}!`}
                </span>
                <Link
                  href="/shop"
                  className="font-black text-[#38BDF8] hover:underline"
                >
                  Cửa Hàng →
                </Link>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  style={{ width: `${progressPct}%`, backgroundColor: meta.hex }}
                  className="h-full rounded-full transition-all"
                />
              </div>
            </div>
          ) : (
            <p className="text-[11px] font-bold text-[#FDE047]">
              Trọn bộ {PET_CATALOG.length}/{PET_CATALOG.length} Pet Sưu Tầm đang
              tỏa sáng cùng bạn!
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

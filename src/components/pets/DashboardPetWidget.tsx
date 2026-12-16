'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Flame, ShoppingBag, Sparkles } from 'lucide-react';
import {
  getNextUnownedPetGoal,
  getPetById,
  PET_RARITY_META,
} from '@/data/pets';
import { getEffectiveSpendableXp } from '@/lib/engine/petEconomy';
import { isMascotSleepy } from '@/lib/engine/srsEngine';
import { PetAvatarStage } from '@/components/pets/PetAvatarStage';
import type { UserStatsRecord } from '@/types/arena';

interface DashboardPetWidgetProps {
  userStats?: UserStatsRecord;
}

export function DashboardPetWidget({ userStats }: DashboardPetWidgetProps) {
  const [lineIdx, setLineIdx] = useState(0);
  const [mountedNow, setMountedNow] = useState<number | null>(null);
  const [wokenUp, setWokenUp] = useState(false);

  useEffect(() => {
    setMountedNow(Date.now());
  }, []);

  const spendableXp = getEffectiveSpendableXp(userStats);
  const ownedIds = userStats?.ownedPetIds ?? [];
  const equippedPet = getPetById(userStats?.equippedPetId);
  const nextGoal = getNextUnownedPetGoal(ownedIds, spendableXp);
  const isSleepy =
    mountedNow !== null &&
    !wokenUp &&
    isMascotSleepy(userStats?.lastStudyAt, mountedNow);

  if (!equippedPet) {
    return (
      <div
        data-testid="dashboard-pet-widget"
        className="flex flex-col justify-between gap-3 rounded-2xl border-2 border-[#18181B] bg-[#0F172A] p-4 text-white shadow-tactile sm:min-w-[270px] lg:max-w-[320px]"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FFBE0B] px-2.5 py-0.5 text-[10px] font-black text-[#18181B]">
              <Sparkles className="h-3 w-3" />
              Pet Đồng Hành
            </span>
            <h2 className="text-sm font-black text-white">
              {ownedIds.length > 0
                ? 'Bạn có Pet chưa trang bị!'
                : 'Chưa có Pet đồng hành'}
            </h2>
            <p className="text-[11px] font-medium text-slate-300">
              {ownedIds.length > 0
                ? 'Mở Túi Đồ để trang bị pet lên Dashboard & ăn mừng chiến thắng.'
                : nextGoal
                  ? nextGoal.missingXp === 0
                    ? `Đã đủ ${nextGoal.nextPet.price.toLocaleString('vi-VN')} XP để rước ${nextGoal.nextPet.name}!`
                    : `Còn thiếu ${nextGoal.missingXp.toLocaleString('vi-VN')} XP để rước ${nextGoal.nextPet.name}.`
                  : 'Ghé Cửa Hàng để mở khóa thú cưng 4 bậc!'}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 font-mono text-[11px] font-black text-[#FDE047]">
            <Flame className="h-3 w-3 fill-current text-[#EA580C]" />
            {spendableXp.toLocaleString('vi-VN')}
          </span>
        </div>

        <Link
          href="/shop"
          data-testid="hero-pet-shop-link"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#10B981] px-3 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm transition hover:brightness-105"
        >
          <ShoppingBag className="h-3.5 w-3.5" />
          {ownedIds.length > 0 ? 'Vào Túi Đồ / Cửa Hàng' : 'Ghé Cửa Hàng Pet'}
        </Link>
      </div>
    );
  }

  const meta = PET_RARITY_META[equippedPet.rarity];
  const line = isSleepy
    ? '2 ngày chưa ôn rồi, công thức sắp bay màu đó...'
    : (equippedPet.idleLines[lineIdx % equippedPet.idleLines.length] ??
      equippedPet.tagline);

  return (
    <div
      data-testid="dashboard-pet-widget"
      style={{ borderColor: meta.hex }}
      className="flex flex-col gap-2.5 rounded-2xl border-[3px] bg-[#0F172A] p-3.5 text-white shadow-tactile lg:w-[330px]"
    >
      <div className="flex items-center gap-3">
        <PetAvatarStage
          pet={equippedPet}
          size="md"
          interactive
          onInteract={() => {
            setWokenUp(true);
            setLineIdx((i) => i + 1);
          }}
          className="shrink-0"
        />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <div className="flex items-center gap-1">
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-black ${meta.badgeClass}`}
              >
                {meta.label}
              </span>
              {isSleepy ? (
                <span className="rounded-full bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-black text-[#92400E]">
                  Zzz...
                </span>
              ) : null}
            </div>
            <Link
              href="/shop"
              data-testid="hero-pet-shop-link"
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-0.5 text-[10px] font-black text-[#FDE047] hover:bg-white/20"
            >
              <ShoppingBag className="h-3 w-3" />
              Đổi Pet
            </Link>
          </div>
          <div className="truncate text-sm font-black text-white">
            {equippedPet.name}
          </div>
          <div className="rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-[11px] font-medium leading-snug text-slate-100">
            &ldquo;{line}&rdquo;
          </div>
        </div>
      </div>
    </div>
  );
}

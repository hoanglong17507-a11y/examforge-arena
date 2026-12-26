'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight,
  Brain,
  Crown,
  Flame,
  Heart,
  Shield,
  ShoppingBag,
  Skull,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  getNextUnownedPetGoal,
  getPetById,
  PET_CATALOG,
  PET_RARITY_META,
} from '@/data/pets';
import { getTodayIsoDate } from '@/lib/db/dexie';
import {
  buildContextualPetSpeech,
  getCollectionBonusInfo,
  getPetBasePerkPct,
  getPetBondInfo,
  PET_ROLE_META,
} from '@/lib/engine/petDepth';
import {
  equipPet,
  getEffectiveSpendableXp,
  patEquippedPet,
} from '@/lib/engine/petEconomy';
import { isMascotSleepy } from '@/lib/engine/srsEngine';
import { soundEngine, triggerHaptic } from '@/lib/audio/soundEngine';
import { usePomodoro } from '@/components/providers/PomodoroContext';
import { PetAvatarStage } from '@/components/pets/PetAvatarStage';
import type { PetRole, UserStatsRecord } from '@/types/arena';

interface DashboardPetWidgetProps {
  userStats?: UserStatsRecord;
  courseName?: string;
  weakestTopic?: { id: string; title: string; masteryScore: number } | null;
  activeMistakeCount?: number;
  daysUntilExam?: number | null;
}

function RoleIcon({ role, className }: { role: PetRole; className?: string }) {
  switch (role) {
    case 'speed':
      return <Zap className={className} />;
    case 'essence':
      return <Brain className={className} />;
    case 'resilience':
      return <Shield className={className} />;
    case 'boss_slayer':
      return <Skull className={className} />;
    case 'all_rounder':
      return <Crown className={className} />;
  }
}

export function DashboardPetWidget({
  userStats,
  courseName,
  weakestTopic = null,
  activeMistakeCount = 0,
  daysUntilExam = null,
}: DashboardPetWidgetProps) {
  const pomodoro = usePomodoro();
  const [lineIdx, setLineIdx] = useState(0);
  const [mountedNow, setMountedNow] = useState<number | null>(null);
  const [mountedToday, setMountedToday] = useState<string | null>(null);
  const [wokenUp, setWokenUp] = useState(false);
  const [quickSwitchOpen, setQuickSwitchOpen] = useState(false);
  const [patPulseKey, setPatPulseKey] = useState(0);
  const [patToast, setPatToast] = useState<string | null>(null);

  useEffect(() => {
    setMountedNow(Date.now());
    setMountedToday(getTodayIsoDate());
  }, []);

  useEffect(() => {
    if (!patToast) return;
    const t = window.setTimeout(() => setPatToast(null), 2200);
    return () => window.clearTimeout(t);
  }, [patToast]);

  const spendableXp = getEffectiveSpendableXp(userStats);
  const ownedIds = useMemo(() => userStats?.ownedPetIds ?? [], [userStats]);
  const ownedPets = useMemo(
    () => PET_CATALOG.filter((p) => ownedIds.includes(p.id)),
    [ownedIds]
  );
  const equippedPet = getPetById(userStats?.equippedPetId);
  const nextGoal = getNextUnownedPetGoal(ownedIds, spendableXp);
  const collection = useMemo(
    () => getCollectionBonusInfo(ownedIds),
    [ownedIds]
  );
  const bondInfo = useMemo(
    () => getPetBondInfo(userStats, equippedPet?.id ?? null, mountedToday),
    [userStats, equippedPet?.id, mountedToday]
  );

  const isSleepy =
    mountedNow !== null &&
    !wokenUp &&
    !(pomodoro.isRunning && pomodoro.phase === 'focus') &&
    isMascotSleepy(userStats?.lastStudyAt, mountedNow);

  const handlePatOrInteract = async () => {
    setWokenUp(true);
    setLineIdx((i) => i + 1);
    setPatPulseKey((k) => k + 1);
    triggerHaptic(15);

    if (!equippedPet) return;
    const res = await patEquippedPet();
    if (!res.ok) return;

    if (res.awardedBond > 0) {
      soundEngine.playPetPat();
      setPatToast(
        res.leveledUp && res.nextTierLabel
          ? `+${res.awardedBond} ♥ · Lên bậc ${res.nextTierLabel}!`
          : `+${res.awardedBond} ♥ Gắn kết hôm nay!`
      );
    } else {
      soundEngine.playClick();
    }
  };

  const handleQuickEquip = async (petId: string) => {
    soundEngine.playPowerUp();
    await equipPet(petId);
    setQuickSwitchOpen(false);
    setLineIdx(0);
    setWokenUp(true);
  };

  if (!equippedPet) {
    return (
      <div
        data-testid="dashboard-pet-widget"
        className="flex w-full flex-col justify-between gap-3.5 rounded-3xl border-[3px] border-[#18181B] bg-[#0F172A] p-5 text-white shadow-tactile lg:w-[460px] xl:w-[500px]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FFBE0B] px-2.5 py-0.5 text-[10px] font-black text-[#18181B]">
                <Sparkles className="h-3 w-3" />
                Pet Đồng Hành
              </span>
              {collection.bonusPct > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/50 bg-[#F59E0B]/20 px-2 py-0.5 text-[10px] font-black text-[#FDE047]">
                  <Trophy className="h-3 w-3" />
                  BST +{collection.bonusPct}% XP
                </span>
              ) : null}
            </div>
            <h2 className="text-base font-black text-white">
              {ownedPets.length > 0
                ? 'Chọn Pet ra trận để bật Nội tại XP!'
                : 'Chưa có Pet đồng hành'}
            </h2>
            <p className="text-xs font-medium leading-relaxed text-slate-300">
              {ownedPets.length > 0
                ? 'Trang bị ngay 1 chạm để mở khóa buff % XP, điểm Gắn Kết và lời nhắc ngữ cảnh.'
                : nextGoal
                  ? nextGoal.missingXp === 0
                    ? `Đã đủ ${nextGoal.nextPet.price.toLocaleString('vi-VN')} XP để rước ${nextGoal.nextPet.name}!`
                    : `Còn thiếu ${nextGoal.missingXp.toLocaleString('vi-VN')} XP để rước ${nextGoal.nextPet.name}.`
                  : 'Ghé Cửa Hàng để mở khóa thú cưng 4 bậc!'}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1 font-mono text-xs font-black text-[#FDE047]">
            <Flame className="h-3.5 w-3.5 fill-current text-[#EA580C]" />
            {spendableXp.toLocaleString('vi-VN')}
          </span>
        </div>

        {ownedPets.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {ownedPets.slice(0, 4).map((p) => {
              const roleMeta = PET_ROLE_META[p.role];
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => void handleQuickEquip(p.id)}
                  className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-left transition hover:bg-white/20"
                >
                  <img
                    src={p.image}
                    alt={p.name}
                    width={32}
                    height={32}
                    className="h-8 w-8 object-contain"
                  />
                  <div className="leading-tight">
                    <div className="text-[11px] font-black text-white">
                      {p.name}
                    </div>
                    <div className="text-[10px] font-bold text-[#FDE047]">
                      {roleMeta.shortLabel}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : null}

        <Link
          href="/shop"
          data-testid="hero-pet-shop-link"
          className="inline-flex items-center justify-center gap-1.5 rounded-2xl border-2 border-[#18181B] bg-[#10B981] px-4 py-2.5 text-xs font-black text-[#18181B] shadow-tactile-sm transition hover:brightness-105"
        >
          <ShoppingBag className="h-3.5 w-3.5" />
          {ownedPets.length > 0 ? 'Vào Túi Đồ / Cửa Hàng' : 'Ghé Cửa Hàng Pet'}
        </Link>
      </div>
    );
  }

  const meta = PET_RARITY_META[equippedPet.rarity];
  const roleMeta = PET_ROLE_META[equippedPet.role];
  const basePerk = getPetBasePerkPct(equippedPet);
  const specialtyTotalPct = basePerk.specialtyPct + bondInfo.tierMeta.extraPerkPct;
  const offSpecialtyTotalPct =
    basePerk.offSpecialtyPct + bondInfo.tierMeta.extraPerkPct;

  const speech = buildContextualPetSpeech({
    pet: equippedPet,
    bondTier: bondInfo.tier,
    isSleepy,
    pomodoro: {
      isRunning: pomodoro.isRunning,
      phase: pomodoro.phase,
      secondsLeft: pomodoro.secondsLeft,
    },
    studyContext: {
      courseName,
      weakestTopic,
      activeMistakeCount,
      daysUntilExam,
      dailyStreak: userStats?.currentDailyStreak ?? 1,
    },
    cycleIndex: lineIdx,
  });

  const isFocusing = pomodoro.isRunning && pomodoro.phase === 'focus';

  return (
    <div
      data-testid="dashboard-pet-widget"
      style={{
        borderColor: meta.hex,
        backgroundImage: `radial-gradient(circle at 18% 35%, ${meta.hex}24, transparent 58%)`,
      }}
      className="flex w-full shrink-0 flex-col gap-3 rounded-3xl border-[3px] bg-[#0F172A] p-4 text-white shadow-tactile sm:p-5 lg:w-[490px] xl:w-[520px]"
    >
      {/* Row 1: Rarity, Role, Bond Badges & Switch / Shop */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`rounded-full border px-2 py-0.5 text-[10px] font-black ${meta.badgeClass}`}
          >
            {meta.label}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black ${roleMeta.badgeClass}`}
          >
            <RoleIcon role={equippedPet.role} className="h-3 w-3" />
            {roleMeta.shortLabel}
          </span>
          <span
            data-testid="pet-bond-badge"
            className="inline-flex items-center gap-1 rounded-full border border-[#FB7185]/60 bg-[#FB7185]/20 px-2 py-0.5 text-[10px] font-black text-[#FFE4E6]"
          >
            <Heart className="h-3 w-3 fill-current text-[#FB7185]" />
            {bondInfo.tierMeta.shortLabel}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {ownedPets.length > 1 ? (
            <button
              type="button"
              data-testid="pet-quick-switch-toggle"
              onClick={() => {
                soundEngine.playClick();
                setQuickSwitchOpen((prev) => !prev);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-black text-white transition hover:bg-white/20"
            >
              <ArrowLeftRight className="h-3 w-3" />
              Đổi nhanh
            </button>
          ) : null}
          <Link
            href="/shop"
            data-testid="hero-pet-shop-link"
            className="inline-flex items-center gap-1 rounded-xl border border-[#FDE047]/40 bg-[#FDE047]/15 px-2.5 py-1 text-[10px] font-black text-[#FDE047] transition hover:bg-[#FDE047]/25"
          >
            <ShoppingBag className="h-3 w-3" />
            Cửa Hàng
          </Link>
        </div>
      </div>

      {/* Collapsible Quick-Switch Strip */}
      {quickSwitchOpen && ownedPets.length > 1 ? (
        <div
          data-testid="pet-quick-switch-panel"
          className="flex gap-2 overflow-x-auto rounded-2xl border border-white/15 bg-black/25 p-2"
        >
          {ownedPets.map((p) => {
            const pRole = PET_ROLE_META[p.role];
            const isCurrent = p.id === equippedPet.id;
            const pBond = userStats?.petBonds?.[p.id]?.points ?? 0;
            return (
              <button
                key={p.id}
                type="button"
                data-testid={`quick-equip-${p.id}`}
                onClick={() => void handleQuickEquip(p.id)}
                className={`flex shrink-0 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition ${
                  isCurrent
                    ? 'border-[#FDE047] bg-[#FDE047]/15'
                    : 'border-white/15 bg-white/5 hover:bg-white/15'
                }`}
              >
                <img
                  src={p.image}
                  alt={p.name}
                  width={32}
                  height={32}
                  className="h-8 w-8 object-contain"
                />
                <div className="leading-tight">
                  <div className="max-w-[92px] truncate text-[10px] font-black text-white">
                    {p.name}
                  </div>
                  <div className="flex items-center gap-1 text-[9px] font-bold text-slate-300">
                    <span>{pRole.shortLabel}</span>
                    <span>·</span>
                    <span className="text-[#FDA4AF]">♥{pBond}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Row 2: Enlarged Hero Avatar + Contextual Speech Bubble */}
      <div className="flex flex-col items-center gap-3.5 sm:flex-row sm:items-center">
        <PetAvatarStage
          pet={equippedPet}
          size="hero"
          bondTier={bondInfo.tier}
          isFocusing={isFocusing}
          isSleepy={isSleepy}
          patPulseKey={patPulseKey}
          interactive
          onInteract={() => void handlePatOrInteract()}
          className="shrink-0"
        />

        <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <h2 className="truncate text-base font-black text-white sm:text-lg">
              {equippedPet.name}
            </h2>
            {speech.moodTag ? (
              <span
                data-testid="pet-mood-tag"
                className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                  isFocusing
                    ? 'bg-[#2563EB] text-white'
                    : isSleepy
                      ? 'bg-[#FEF3C7] text-[#92400E]'
                      : 'bg-[#FB7185]/25 text-[#FFE4E6]'
                }`}
              >
                {speech.moodTag}
              </span>
            ) : null}
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-slate-100">
            &ldquo;{speech.text}&rdquo;
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            {speech.quickAction ? (
              <Link
                href={speech.quickAction.href}
                data-testid="pet-context-cta"
                className="inline-flex items-center gap-1 rounded-xl border border-[#38BDF8]/50 bg-[#0284C7]/25 px-2.5 py-1 text-[11px] font-black text-[#7DD3FC] transition hover:bg-[#0284C7]/40"
              >
                {speech.quickAction.label}
              </Link>
            ) : null}

            <button
              type="button"
              data-testid="pet-pat-btn"
              onClick={() => void handlePatOrInteract()}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-black transition active:scale-95 ${
                bondInfo.canPatToday
                  ? 'border-[#FB7185] bg-[#FB7185] text-[#18181B] hover:brightness-105'
                  : 'border-white/20 bg-white/10 text-[#FFE4E6] hover:bg-white/20'
              }`}
            >
              <Heart className="h-3 w-3 fill-current" />
              {patToast
                ? patToast
                : bondInfo.canPatToday
                  ? 'Vuốt ve (+5 ♥ hôm nay)'
                  : 'Chơi cùng pet'}
            </button>
          </div>
        </div>
      </div>

      {/* Row 3: Bond Progress Bar */}
      <div className="space-y-1 rounded-2xl border border-white/10 bg-black/25 px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold">
          <span
            data-testid="pet-bond-points"
            className="inline-flex items-center gap-1 text-[#FDA4AF]"
          >
            <Heart className="h-3 w-3 fill-current text-[#FB7185]" />
            {bondInfo.tierMeta.nextPoints !== null
              ? `Gắn kết: ${bondInfo.points}/${bondInfo.tierMeta.nextPoints}`
              : `Gắn kết: ${bondInfo.points} · Tối đa`}
          </span>
          <span className="text-slate-300">{bondInfo.tierMeta.rewardHint}</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
          <div
            style={{ width: `${bondInfo.progressPct}%` }}
            className="h-full rounded-full bg-gradient-to-r from-[#FB7185] to-[#F59E0B] transition-all duration-300"
          />
        </div>
      </div>

      {/* Row 4: Active Perks & Collection Set Bonus */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2">
          <Zap className="h-4 w-4 shrink-0 text-[#FDE047]" />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[11px] font-black text-white">
              {equippedPet.role === 'all_rounder'
                ? `Mọi chế độ: +${specialtyTotalPct}% XP`
                : `${roleMeta.shortLabel}: +${specialtyTotalPct}% XP`}
            </div>
            <div className="truncate text-[10px] font-medium text-slate-300">
              {equippedPet.role === 'all_rounder'
                ? bondInfo.tierMeta.extraPerkPct > 0
                  ? 'Gồm +5% Cạ Cứng'
                  : 'Buff đều mọi trận'
                : `+${offSpecialtyTotalPct}% chế độ khác${bondInfo.tierMeta.extraPerkPct > 0 ? ' · +5% Cạ Cứng' : ''}`}
            </div>
          </div>
        </div>

        <Link
          href="/shop"
          className="flex items-center gap-2 rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-3 py-2 transition hover:bg-[#F59E0B]/20"
        >
          <Trophy className="h-4 w-4 shrink-0 text-[#FDE047]" />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[11px] font-black text-[#FDE047]">
              BST {collection.ownedCount}/{collection.totalCatalog}: +
              {collection.bonusPct}% XP
            </div>
            <div className="truncate text-[10px] font-medium text-amber-100/80">
              {collection.nextMilestone
                ? `Thêm ${collection.remainingToNext} pet → +${collection.nextMilestone.bonusPct}%`
                : 'Đã mở khóa tối đa!'}
            </div>
          </div>
        </Link>
      </div>
    </div>
  );
}
'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Backpack,
  Check,
  Flame,
  Heart,
  Lock,
  Search,
  ShoppingBag,
  Sparkles,
  Swords,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { db } from '@/lib/db/dexie';
import { useSafeLiveQuery } from '@/lib/db/hooks';
import {
  getNextUnownedPetGoal,
  PET_CATALOG,
  PET_RARITY_META,
  type PetDefinition,
  type PetRarity,
} from '@/data/pets';
import {
  COLLECTION_MILESTONES,
  getCollectionBonusInfo,
  getPetBasePerkPct,
  getPetBondInfo,
  PET_ROLE_META,
  PET_ROLE_ORDER,
} from '@/lib/engine/petDepth';
import {
  buyPet,
  equipPet,
  getEffectiveSpendableXp,
} from '@/lib/engine/petEconomy';
import { PetAvatarStage } from '@/components/pets/PetAvatarStage';
import { launchPetCelebrationConfetti } from '@/components/pets/petConfetti';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { soundEngine } from '@/lib/audio/soundEngine';
import type { PetRole } from '@/types/arena';

const RARITY_FILTERS: Array<{ id: 'all' | PetRarity; label: string }> = [
  { id: 'all', label: `Tất cả (${PET_CATALOG.length})` },
  {
    id: 'common',
    label: `Phổ thông (${PET_CATALOG.filter((p) => p.rarity === 'common').length})`,
  },
  {
    id: 'rare',
    label: `Hiếm (${PET_CATALOG.filter((p) => p.rarity === 'rare').length})`,
  },
  {
    id: 'epic',
    label: `Sử thi (${PET_CATALOG.filter((p) => p.rarity === 'epic').length})`,
  },
  {
    id: 'legendary',
    label: `Huyền thoại (${PET_CATALOG.filter((p) => p.rarity === 'legendary').length})`,
  },
];

export default function PetShopPage() {
  const userStats = useSafeLiveQuery(
    () => db.userStats.get('singleton'),
    [],
    undefined
  );

  const [activeTab, setActiveTab] = useState<'shop' | 'bag'>('shop');
  const [rarityFilter, setRarityFilter] = useState<'all' | PetRarity>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | PetRole>('all');
  const [petSearch, setPetSearch] = useState('');
  const [onlyAffordable, setOnlyAffordable] = useState(false);
  const [selectedPetId, setSelectedPetId] = useState<string>(PET_CATALOG[0].id);
  const [lineIdx, setLineIdx] = useState(0);
  const [previewCelebrating, setPreviewCelebrating] = useState(false);
  const [confirmBuyPetId, setConfirmBuyPetId] = useState<string | null>(null);
  const [purchasedPet, setPurchasedPet] = useState<PetDefinition | null>(null);
  const [unlockedMilestoneBonus, setUnlockedMilestoneBonus] = useState<
    number | null
  >(null);
  const [busyAction, setBusyAction] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const showcaseRef = useRef<HTMLElement | null>(null);
  const confettiCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      confettiCleanupRef.current?.();
    };
  }, []);

  useEscapeKey(Boolean(purchasedPet), () => setPurchasedPet(null));

  const spendableXp = getEffectiveSpendableXp(userStats);
  const totalXp = userStats?.totalXp ?? 0;
  const ownedIds = useMemo(() => userStats?.ownedPetIds ?? [], [userStats]);
  const ownedSet = useMemo(() => new Set(ownedIds), [ownedIds]);
  const equippedPetId = userStats?.equippedPetId ?? null;

  const collectionInfo = useMemo(
    () => getCollectionBonusInfo(ownedIds),
    [ownedIds]
  );

  const displayedPets = useMemo(() => {
    const q = petSearch.trim().toLowerCase();
    const base =
      activeTab === 'bag'
        ? PET_CATALOG.filter((p) => ownedSet.has(p.id))
        : PET_CATALOG;
    return base.filter((p) => {
      if (rarityFilter !== 'all' && p.rarity !== rarityFilter) return false;
      if (roleFilter !== 'all' && p.role !== roleFilter) return false;
      if (
        activeTab === 'shop' &&
        onlyAffordable &&
        (ownedSet.has(p.id) || spendableXp < p.price)
      ) {
        return false;
      }
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.tagline.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [activeTab, ownedSet, rarityFilter, roleFilter, onlyAffordable, spendableXp, petSearch]);

  const activePet = useMemo(() => {
    return (
      PET_CATALOG.find((p) => p.id === selectedPetId) ??
      displayedPets[0] ??
      PET_CATALOG[0]
    );
  }, [selectedPetId, displayedPets]);

  const activeMeta = PET_RARITY_META[activePet.rarity];
  const activeRoleMeta = PET_ROLE_META[activePet.role];
  const activeBasePerk = getPetBasePerkPct(activePet);
  const activeBondInfo = useMemo(
    () => getPetBondInfo(userStats, activePet.id, null),
    [userStats, activePet.id]
  );
  const isActiveOwned = ownedSet.has(activePet.id);
  const isActiveEquipped = equippedPetId === activePet.id;
  const canAffordActive = spendableXp >= activePet.price;
  const nextGoal = useMemo(
    () => getNextUnownedPetGoal(ownedIds, spendableXp),
    [ownedIds, spendableXp]
  );

  const handleBuy = async () => {
    if (busyAction || isActiveOwned) return;
    if (activePet.rarity !== 'common' && confirmBuyPetId !== activePet.id) {
      soundEngine.playClick();
      setConfirmBuyPetId(activePet.id);
      return;
    }

    const prevCollectionBonus = collectionInfo.bonusPct;
    setBusyAction(true);
    setConfirmBuyPetId(null);
    setFeedback(null);
    const res = await buyPet(activePet.id);
    setBusyAction(false);

    if (!res.ok) {
      soundEngine.playWrong();
      setFeedback({
        type: 'error',
        message: res.error ?? 'Không thể mở khóa pet.',
      });
      return;
    }

    const nextCollectionBonus = getCollectionBonusInfo(
      res.stats?.ownedPetIds
    ).bonusPct;
    setUnlockedMilestoneBonus(
      nextCollectionBonus > prevCollectionBonus ? nextCollectionBonus : null
    );
    soundEngine.playNewRecord();
    confettiCleanupRef.current?.();
    confettiCleanupRef.current = launchPetCelebrationConfetti(activeMeta.hex);
    setPreviewCelebrating(true);
    setPurchasedPet(activePet);
    setFeedback({
      type: 'success',
      message: `Đã rước ${activePet.name} vào Túi Đồ! Dùng ngay không cần cày cấp.`,
    });
  };

  const handleToggleEquip = async () => {
    if (busyAction || !isActiveOwned) return;
    setBusyAction(true);
    setFeedback(null);
    const nextEquip = isActiveEquipped ? null : activePet.id;
    const res = await equipPet(nextEquip);
    setBusyAction(false);

    if (!res.ok) {
      soundEngine.playWrong();
      setFeedback({
        type: 'error',
        message: res.error ?? 'Không thể đổi trạng thái trang bị.',
      });
      return;
    }

    soundEngine.playPowerUp();
    setFeedback({
      type: 'success',
      message: nextEquip
        ? `Đã trang bị ${activePet.name} lên Dashboard & Tổng kết chiến thắng!`
        : `Đã tháo ${activePet.name} về Túi Đồ.`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-3xl border-2 border-[#18181B] bg-[#EFF6FF] p-5 shadow-tactile-lg">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/"
                className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-white px-2.5 py-1 text-xs font-black text-[#18181B] hover:bg-[#FFFDF7]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Dashboard
              </Link>
              <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#18181B] bg-[#FFBE0B] px-3 py-0.5 text-xs font-black text-[#18181B]">
                <Sparkles className="h-3.5 w-3.5" />
                Sưu Tầm 4 Bậc · Dùng Ngay
              </span>
            </div>
            <h1 className="text-xl font-black text-[#18181B] sm:text-2xl">
              Cửa Hàng Pet &amp; Túi Đồ Đồng Hành
            </h1>
            <p className="text-xs font-medium text-[#3F3F46] sm:text-sm">
              Dùng XP kiếm từ luyện đề để mở khóa bạn đồng hành 4 bậc. Mua pet
              không làm giảm Tổng XP thành tích! Thưởng{' '}
              <strong>x2 XP</strong> khi Phục thù Kho Lỗi Sai / Ôn SRS và{' '}
              <strong>x2.5 XP</strong> khi hạ Trùm Cuối Kì.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              data-testid="shop-spendable-xp"
              className="rounded-2xl border-2 border-[#18181B] bg-[#FEF9C3] px-4 py-2.5 shadow-tactile-sm"
            >
              <div className="text-[10px] font-black uppercase text-[#854D0E]">
                XP Mua Sắm Hiện Có
              </div>
              <div className="flex items-center gap-1.5 font-mono text-lg font-black text-[#18181B]">
                <Flame className="h-4 w-4 fill-current text-[#EA580C]" />
                <span>{spendableXp.toLocaleString('vi-VN')} XP</span>
              </div>
            </div>

            <div className="rounded-2xl border-2 border-[#18181B] bg-white px-4 py-2.5 shadow-tactile-sm">
              <div className="text-[10px] font-black uppercase text-[#52525B]">
                Tổng Thành Tích (Không Đổi)
              </div>
              <div className="font-mono text-sm font-black text-[#2563EB]">
                {totalXp.toLocaleString('vi-VN')} XP · {ownedIds.length}/
                {PET_CATALOG.length} Pet
              </div>
            </div>
          </div>
        </div>

        {/* Collection Set Bonus Milestone Strip */}
        <div
          data-testid="collection-milestones-bar"
          className="mt-4 flex flex-col gap-2 rounded-2xl border-2 border-[#18181B] bg-white p-3.5 shadow-tactile-sm lg:flex-row lg:items-center lg:justify-between"
        >
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#FEF3C7] text-[#B45309]">
              <Trophy className="h-4 w-4" />
            </div>
            <div className="leading-tight">
              <div className="text-xs font-black text-[#18181B]">
                Bộ Sưu Tập Vĩnh Viễn:{' '}
                <span className="font-mono text-[#EA580C]">
                  +{collectionInfo.bonusPct}% XP toàn hệ thống
                </span>
              </div>
              <div className="text-[11px] font-medium text-[#52525B]">
                {collectionInfo.nextMilestone
                  ? `Đang có ${collectionInfo.ownedCount}/${collectionInfo.totalCatalog} pet · thêm ${collectionInfo.remainingToNext} pet nữa mở +${collectionInfo.nextMilestone.bonusPct}% XP`
                  : `Đã mở khóa trọn bộ ${collectionInfo.totalCatalog}/${collectionInfo.totalCatalog} pet — tối đa +25% XP!`}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {COLLECTION_MILESTONES.map((ms) => {
              const unlocked = collectionInfo.ownedCount >= ms.count;
              return (
                <span
                  key={ms.count}
                  className={`inline-flex items-center gap-1 rounded-xl border-2 px-2.5 py-1 text-[10px] font-black ${
                    unlocked
                      ? 'border-[#18181B] bg-[#10B981] text-[#18181B]'
                      : 'border-[#D4D4D8] bg-[#FFFDF7] text-[#71717A]'
                  }`}
                >
                  {unlocked ? <Check className="h-3 w-3" /> : null}
                  {ms.count} pet → +{ms.bonusPct}%
                </span>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Split Layout: Showcase Stage (Left) + Collection Grid (Right) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Large Showcase Card */}
        <section
          ref={showcaseRef}
          className="scroll-mt-16 flex flex-col justify-between rounded-3xl border-2 border-[#18181B] bg-[#0F172A] p-5 text-white shadow-tactile-lg lg:sticky lg:top-20 lg:col-span-5 lg:self-start"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-full border-2 px-3 py-0.5 text-xs font-black ${activeMeta.badgeClass}`}
                >
                  {activeMeta.label}
                </span>
                <span
                  className={`rounded-full border-2 px-2.5 py-0.5 text-[11px] font-black ${activeRoleMeta.badgeClass}`}
                >
                  {activeRoleMeta.shortLabel}
                </span>
              </div>
              <span className="shrink-0 font-mono text-xs font-black text-[#FDE047]">
                {isActiveOwned
                  ? isActiveEquipped
                    ? 'ĐANG TRANG BỊ'
                    : 'ĐÃ SỞ HỮU'
                  : `${activePet.price.toLocaleString('vi-VN')} XP`}
              </span>
            </div>

            {/* Interactive Preview */}
            <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#131B2E]/90 p-5">
              <PetAvatarStage
                pet={activePet}
                size="xl"
                bondTier={isActiveOwned ? activeBondInfo.tier : 0}
                celebrating={previewCelebrating}
                interactive
                onInteract={() => setLineIdx((i) => i + 1)}
              />
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                <span className="text-[11px] font-bold text-slate-400">
                  Chạm pet để đổi câu thoại
                </span>
                <button
                  type="button"
                  data-testid="preview-celebrate-btn"
                  onClick={() => {
                    soundEngine.playClick();
                    setPreviewCelebrating((prev) => !prev);
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-[10px] font-black transition ${
                    previewCelebrating
                      ? 'border-[#F59E0B] bg-[#FEF3C7] text-[#92400E]'
                      : 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  {previewCelebrating ? 'Dừng ăn mừng' : 'Xem thử ăn mừng'}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="text-xl font-black text-white">
                {activePet.name}
              </h2>
              <p className="text-xs font-medium leading-relaxed text-slate-300">
                {activePet.tagline}
              </p>
              <div className="rounded-2xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-semibold italic text-slate-200">
                &ldquo;
                {activePet.idleLines[lineIdx % activePet.idleLines.length]}
                &rdquo;
              </div>

              {/* Role & XP Passive Perk Box */}
              <div className="space-y-1.5 rounded-2xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 p-3">
                <div className="flex items-center justify-between gap-2 text-[11px] font-black text-[#FDE047]">
                  <span className="inline-flex items-center gap-1">
                    <Zap className="h-3.5 w-3.5" />
                    Hệ: {activeRoleMeta.label}
                  </span>
                  <span className="font-mono">
                    +{activeBasePerk.specialtyPct + (isActiveOwned ? activeBondInfo.tierMeta.extraPerkPct : 0)}% XP
                  </span>
                </div>
                <p className="text-[11px] font-medium text-amber-100/90">
                  Sở trường: {activeRoleMeta.specialtyDesc}
                  {activePet.role !== 'all_rounder'
                    ? ` · +${activeBasePerk.offSpecialtyPct + (isActiveOwned ? activeBondInfo.tierMeta.extraPerkPct : 0)}% chế độ khác.`
                    : '.'}
                </p>
              </div>

              {/* Owned Pet Bond Meter */}
              {isActiveOwned ? (
                <div className="space-y-1.5 rounded-2xl border border-[#FB7185]/35 bg-[#FB7185]/10 p-3">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-black text-[#FFE4E6]">
                    <span className="inline-flex items-center gap-1">
                      <Heart className="h-3.5 w-3.5 fill-current text-[#FB7185]" />
                      Gắn kết: {activeBondInfo.tierMeta.label}
                    </span>
                    <span className="font-mono">
                      {activeBondInfo.tierMeta.nextPoints !== null
                        ? `${activeBondInfo.points}/${activeBondInfo.tierMeta.nextPoints}`
                        : `${activeBondInfo.points} (MAX)`}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      style={{ width: `${activeBondInfo.progressPct}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-[#FB7185] to-[#F59E0B]"
                    />
                  </div>
                  <p className="text-[10px] font-medium text-rose-100/85">
                    {activeBondInfo.sessionsTogether} phiên học cùng ·{' '}
                    {activeBondInfo.tierMeta.rewardHint}
                  </p>
                </div>
              ) : null}
            </div>
          </div>

          <div className="mt-5 space-y-2.5 border-t border-white/15 pt-4">
            {feedback ? (
              <div
                className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                  feedback.type === 'success'
                    ? 'border-[#10B981] bg-[#065F46]/60 text-[#D1FAE5]'
                    : 'border-[#F43F5E] bg-[#9F1239]/60 text-[#FFE4E6]'
                }`}
              >
                {feedback.message}
              </div>
            ) : null}

            {!isActiveOwned ? (
              <button
                type="button"
                disabled={!canAffordActive || busyAction}
                onClick={() => void handleBuy()}
                data-testid="buy-pet-btn"
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#10B981] px-4 py-3 text-sm font-black text-[#18181B] shadow-tactile transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-300"
              >
                {canAffordActive ? (
                  <>
                    <ShoppingBag className="h-4 w-4" />
                    {confirmBuyPetId === activePet.id
                      ? `Bấm lần nữa để xác nhận · ${activePet.price.toLocaleString('vi-VN')} XP`
                      : `Mua ngay · ${activePet.price.toLocaleString('vi-VN')} XP`}
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" />
                    Còn thiếu{' '}
                    {(activePet.price - spendableXp).toLocaleString('vi-VN')} XP
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleToggleEquip()}
                data-testid="equip-pet-btn"
                className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#18181B] px-4 py-3 text-sm font-black shadow-tactile transition active:translate-x-[2px] active:translate-y-[2px] active:shadow-none ${
                  isActiveEquipped
                    ? 'bg-[#FFBE0B] text-[#18181B] hover:brightness-105'
                    : 'bg-[#3B82F6] text-white hover:brightness-105'
                }`}
              >
                <Check className="h-4 w-4" />
                {isActiveEquipped
                  ? 'Đang trang bị (Bấm để tháo)'
                  : 'Trang bị lên Dashboard ngay'}
              </button>
            )}

            {nextGoal ? (
              <p className="text-center text-[11px] font-semibold text-slate-300">
                Mục tiêu gần nhất:{' '}
                {nextGoal.missingXp === 0
                  ? `Đã đủ XP rước ${nextGoal.nextPet.name}!`
                  : `Còn thiếu ${nextGoal.missingXp.toLocaleString('vi-VN')} XP nữa để rước ${nextGoal.nextPet.name}`}
              </p>
            ) : (
              <p className="text-center text-[11px] font-bold text-[#FDE047]">
                Bạn đã sưu tầm trọn bộ {PET_CATALOG.length}/
                {PET_CATALOG.length} linh vật ExamForge Arena!
              </p>
            )}
          </div>
        </section>

        {/* Right: Tabs + Filter + 4-Tier Grid */}
        <section className="space-y-4 rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile lg:col-span-7">
          {/* 2 Tabs: Cửa Hàng / Túi Đồ */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setActiveTab('shop');
                }}
                data-testid="shop-tab-btn"
                className={`inline-flex items-center gap-1.5 rounded-2xl border-2 border-[#18181B] px-4 py-2 text-xs font-black transition ${
                  activeTab === 'shop'
                    ? 'bg-[#2563EB] text-white shadow-tactile-sm'
                    : 'bg-[#FFFDF7] text-[#18181B] hover:bg-[#EFF6FF]'
                }`}
              >
                <ShoppingBag className="h-4 w-4" />
                Cửa Hàng ({PET_CATALOG.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setActiveTab('bag');
                  setConfirmBuyPetId(null);
                  setPreviewCelebrating(false);
                  if (!ownedSet.has(selectedPetId) && ownedIds.length > 0) {
                    setSelectedPetId(equippedPetId ?? ownedIds[0]);
                  }
                }}
                data-testid="bag-tab-btn"
                className={`inline-flex items-center gap-1.5 rounded-2xl border-2 border-[#18181B] px-4 py-2 text-xs font-black transition ${
                  activeTab === 'bag'
                    ? 'bg-[#10B981] text-[#18181B] shadow-tactile-sm'
                    : 'bg-[#FFFDF7] text-[#18181B] hover:bg-[#D1FAE5]'
                }`}
              >
                <Backpack className="h-4 w-4" />
                Túi Đồ ({ownedIds.length}/{PET_CATALOG.length})
              </button>
            </div>

            <Link
              href="/lobby"
              className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#FFE4E6] px-3 py-1.5 text-[11px] font-black text-[#BE123C] hover:brightness-95"
            >
              <Swords className="h-3.5 w-3.5" />
              Cày XP ngay
            </Link>
          </div>

          {/* Search + Affordable + Rarity Filter Chips */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[180px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#52525B]" />
                <input
                  type="text"
                  value={petSearch}
                  onChange={(e) => setPetSearch(e.target.value)}
                  placeholder="Tìm tên pet hoặc rồng..."
                  data-testid="pet-search-input"
                  className="w-full rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] py-1.5 pl-8 pr-3 text-xs font-semibold text-[#18181B] placeholder-[#71717A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>

              {activeTab === 'shop' ? (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setOnlyAffordable((prev) => !prev);
                  }}
                  data-testid="pet-affordable-filter"
                  className={`inline-flex shrink-0 items-center gap-1 rounded-xl border-2 px-3 py-1.5 text-[11px] font-black transition ${
                    onlyAffordable
                      ? 'border-[#18181B] bg-[#10B981] text-[#18181B] shadow-tactile-sm'
                      : 'border-[#D4D4D8] bg-[#FFFDF7] text-[#52525B] hover:border-[#18181B]'
                  }`}
                >
                  <Flame className="h-3.5 w-3.5 text-[#EA580C]" />
                  Đủ XP mua ngay
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {RARITY_FILTERS.map((f) => {
                const active = rarityFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setRarityFilter(f.id);
                    }}
                    className={`rounded-xl border-2 px-3 py-1 text-[11px] font-black transition ${
                      active
                        ? 'border-[#18181B] bg-[#FFBE0B] text-[#18181B] shadow-tactile-sm'
                        : 'border-[#D4D4D8] bg-[#FFFDF7] text-[#52525B] hover:border-[#18181B]'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            {/* Role Filter Chips */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                data-testid="role-filter-all"
                onClick={() => {
                  soundEngine.playClick();
                  setRoleFilter('all');
                }}
                className={`rounded-xl border-2 px-2.5 py-1 text-[10px] font-black transition ${
                  roleFilter === 'all'
                    ? 'border-[#18181B] bg-[#0F172A] text-white shadow-tactile-sm'
                    : 'border-[#D4D4D8] bg-white text-[#52525B] hover:border-[#18181B]'
                }`}
              >
                Tất cả hệ
              </button>
              {PET_ROLE_ORDER.map((r) => {
                const rm = PET_ROLE_META[r];
                const active = roleFilter === r;
                return (
                  <button
                    key={r}
                    type="button"
                    data-testid={`role-filter-${r}`}
                    onClick={() => {
                      soundEngine.playClick();
                      setRoleFilter(r);
                    }}
                    className={`rounded-xl border-2 px-2.5 py-1 text-[10px] font-black transition ${
                      active
                        ? `${rm.badgeClass} shadow-tactile-sm`
                        : 'border-[#D4D4D8] bg-white text-[#52525B] hover:border-[#18181B]'
                    }`}
                  >
                    {rm.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Grid */}
          {displayedPets.length === 0 ? (
            activeTab === 'bag' && ownedIds.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-[#D4D4D8] bg-[#FFFDF7] p-8 text-center">
                <p className="text-sm font-black text-[#18181B]">
                  Túi đồ đang trống
                </p>
                <p className="mt-1 text-xs font-medium text-[#52525B]">
                  Chuyển sang tab Cửa Hàng để rước người bạn đồng hành đầu tiên
                  bằng XP!
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('shop')}
                  className="mt-3 rounded-xl border-2 border-[#18181B] bg-[#2563EB] px-4 py-2 text-xs font-black text-white shadow-tactile-sm"
                >
                  Mở Cửa Hàng
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border-2 border-dashed border-[#D4D4D8] bg-[#FFFDF7] p-8 text-center">
                <p className="text-sm font-black text-[#18181B]">
                  Không tìm thấy pet phù hợp
                </p>
                <p className="mt-1 text-xs font-medium text-[#52525B]">
                  Thử bỏ lọc Đủ XP hoặc đổi từ khóa tìm kiếm để xem toàn bộ 23
                  linh vật.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setRarityFilter('all');
                    setRoleFilter('all');
                    setPetSearch('');
                    setOnlyAffordable(false);
                  }}
                  className="mt-3 rounded-xl border-2 border-[#18181B] bg-[#FFBE0B] px-4 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm"
                >
                  Xóa bộ lọc
                </button>
              </div>
            )
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {displayedPets.map((pet) => {
                const meta = PET_RARITY_META[pet.rarity];
                const roleMeta = PET_ROLE_META[pet.role];
                const basePerk = getPetBasePerkPct(pet);
                const bondInfo = getPetBondInfo(userStats, pet.id, null);
                const isSelected = activePet.id === pet.id;
                const isOwned = ownedSet.has(pet.id);
                const isEquipped = equippedPetId === pet.id;
                const affordable = spendableXp >= pet.price;

                return (
                  <button
                    key={pet.id}
                    type="button"
                    data-testid={`pet-card-${pet.id}`}
                    onClick={() => {
                      soundEngine.playClick();
                      setSelectedPetId(pet.id);
                      setLineIdx(0);
                      setConfirmBuyPetId(null);
                      setPreviewCelebrating(false);
                      setFeedback(null);
                      if (
                        typeof window !== 'undefined' &&
                        window.innerWidth < 1024
                      ) {
                        showcaseRef.current?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'start',
                        });
                      }
                    }}
                    style={{ borderColor: meta.hex }}
                    className={`group relative flex flex-col items-center rounded-2xl border-[3px] p-3 text-center transition ${
                      isSelected
                        ? 'bg-[#0F172A] text-white shadow-tactile'
                        : `${meta.cardClass} text-[#18181B] hover:-translate-y-0.5`
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span
                        className={`shrink-0 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[9px] font-black uppercase ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      {isEquipped ? (
                        <span className="shrink-0 whitespace-nowrap rounded-md bg-[#FFBE0B] px-1.5 py-0.5 text-[9px] font-black text-[#18181B]">
                          Đang đeo
                        </span>
                      ) : isOwned ? (
                        <span className="shrink-0 whitespace-nowrap rounded-md bg-[#10B981] px-1.5 py-0.5 text-[9px] font-black text-[#18181B]">
                          Đã có
                        </span>
                      ) : null}
                    </div>

                    <div className="my-2 flex h-24 w-24 items-center justify-center rounded-xl bg-[#0F172A]/95 p-1.5">
                      <img
                        src={pet.image}
                        alt={pet.name}
                        width={512}
                        height={512}
                        loading="lazy"
                        style={{ filter: meta.glowStyle }}
                        className="h-full w-full object-contain transition group-hover:scale-105"
                      />
                    </div>

                    <div className="line-clamp-2 min-h-[2rem] text-xs font-black leading-tight">
                      {pet.name}
                    </div>
                    <div
                      className={`mt-0.5 text-[10px] font-bold ${
                        isSelected ? 'text-slate-300' : 'text-[#52525B]'
                      }`}
                    >
                      {roleMeta.shortLabel} · +
                      {basePerk.specialtyPct +
                        (isOwned ? bondInfo.tierMeta.extraPerkPct : 0)}
                      %
                      {isOwned && bondInfo.points > 0
                        ? ` · ♥${bondInfo.points}`
                        : ''}
                    </div>
                    <div
                      className={`mt-1 font-mono text-[11px] font-black ${
                        isSelected
                          ? 'text-[#FDE047]'
                          : isOwned
                            ? 'text-[#059669]'
                            : affordable
                              ? 'text-[#2563EB]'
                              : 'text-[#71717A]'
                      }`}
                    >
                      {isOwned
                        ? isEquipped
                          ? 'Đang đồng hành'
                          : 'Bấm để trang bị'
                        : `${pet.price.toLocaleString('vi-VN')} XP`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Purchase Celebration Modal */}
      {purchasedPet ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Chúc mừng mở khóa ${purchasedPet.name}`}
        >
          {(() => {
            const modalMeta = PET_RARITY_META[purchasedPet.rarity];
            const isNowEquipped = equippedPetId === purchasedPet.id;
            return (
              <div
                style={{
                  borderColor: modalMeta.hex,
                  backgroundImage: `radial-gradient(circle at 50% 28%, ${modalMeta.hex}2e, transparent 65%)`,
                }}
                className="relative w-full max-w-md space-y-4 rounded-3xl border-[3px] bg-[#0F172A] p-6 text-center text-white shadow-2xl"
              >
                <button
                  type="button"
                  onClick={() => setPurchasedPet(null)}
                  aria-label="Đóng thông báo chúc mừng"
                  className="absolute right-4 top-4 rounded-xl border border-white/20 bg-white/10 p-1.5 text-white hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>

                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FFBE0B] px-3 py-1 text-xs font-black text-[#18181B]">
                  <Sparkles className="h-3.5 w-3.5" />
                  MỞ KHÓA THÀNH CÔNG!
                </div>

                <div className="flex justify-center py-2">
                  <PetAvatarStage
                    pet={purchasedPet}
                    size="xl"
                    celebrating
                  />
                </div>

                <div className="space-y-1.5">
                  <span
                    className={`inline-block rounded-full border px-3 py-0.5 text-[11px] font-black ${modalMeta.badgeClass}`}
                  >
                    {modalMeta.label}
                  </span>
                  <h3 className="text-2xl font-black text-white">
                    {purchasedPet.name}
                  </h3>
                  <p className="rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-semibold italic text-slate-100">
                    &ldquo;
                    {purchasedPet.victoryLines[0] ?? purchasedPet.tagline}
                    &rdquo;
                  </p>
                  {unlockedMilestoneBonus !== null ? (
                    <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#10B981] bg-[#065F46]/60 px-3 py-1.5 text-xs font-black text-[#D1FAE5]">
                      <Trophy className="h-4 w-4 text-[#FDE047]" />
                      Mở khóa mốc Bộ Sưu Tập: +{unlockedMilestoneBonus}% XP vĩnh viễn!
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                  {!isNowEquipped ? (
                    <button
                      type="button"
                      onClick={() => {
                        void equipPet(purchasedPet.id);
                        soundEngine.playPowerUp();
                        setPurchasedPet(null);
                      }}
                      className="flex-1 rounded-2xl border-2 border-[#18181B] bg-[#3B82F6] px-4 py-2.5 text-xs font-black text-white shadow-tactile-sm hover:brightness-105"
                    >
                      Trang bị ngay
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setPurchasedPet(null)}
                    className="flex-1 rounded-2xl border-2 border-[#18181B] bg-[#10B981] px-4 py-2.5 text-xs font-black text-[#18181B] shadow-tactile-sm hover:brightness-105"
                  >
                    {isNowEquipped ? 'Tuyệt vời! (Đang trang bị)' : 'Xong'}
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      ) : null}
    </div>
  );
}

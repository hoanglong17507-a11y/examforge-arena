'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Flame, PartyPopper } from 'lucide-react';
import { db } from '@/lib/db/dexie';
import { useSafeLiveQuery } from '@/lib/db/hooks';
import { getPetById, PET_RARITY_META } from '@/data/pets';
import { launchPetCelebrationConfetti } from '@/components/pets/petConfetti';

interface SessionCelebrationBannerProps {
  xpEarned: number;
  title: string;
  subtitle?: string;
  isCalculatingXp?: boolean;
  celebrationKey?: string;
}

export function SessionCelebrationBanner({
  xpEarned,
  title,
  subtitle,
  isCalculatingXp = false,
  celebrationKey = 'default',
}: SessionCelebrationBannerProps) {
  const userStats = useSafeLiveQuery(
    () => db.userStats.get('singleton'),
    [],
    undefined
  );

  const equippedPet = getPetById(userStats?.equippedPetId);
  const accentHex = equippedPet
    ? PET_RARITY_META[equippedPet.rarity].hex
    : '#FFBE0B';

  const [displayedXp, setDisplayedXp] = useState(0);
  const confettiFiredKeyRef = useRef<string | null>(null);
  const accentHexRef = useRef(accentHex);
  accentHexRef.current = accentHex;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (confettiFiredKeyRef.current === celebrationKey) return;
    confettiFiredKeyRef.current = celebrationKey;

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    return launchPetCelebrationConfetti(accentHexRef.current);
  }, [celebrationKey]);

  useEffect(() => {
    const safeTarget = Math.max(0, Math.round(xpEarned));
    if (safeTarget === 0) {
      setDisplayedXp(0);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setDisplayedXp(safeTarget);
      return;
    }

    const durationMs = 450;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayedXp(Math.round(safeTarget * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [xpEarned]);

  return (
    <div
      data-testid="session-celebration-banner"
      style={{
        backgroundImage: `radial-gradient(circle at 15% 20%, ${accentHex}28, transparent 58%)`,
      }}
      className="flex flex-col items-center justify-between gap-3 rounded-2xl border-2 border-[#18181B] bg-[#FFFBEB] p-4 text-center shadow-tactile-sm sm:flex-row sm:text-left"
    >
      <div className="flex flex-col items-center gap-2.5 sm:flex-row sm:text-left">
        <div
          style={{ backgroundColor: accentHex }}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[#18181B] text-[#18181B] shadow-tactile-sm"
        >
          <PartyPopper className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-black text-[#18181B] sm:text-base">
            {title}
          </div>
          {subtitle ? (
            <p className="mt-0.5 text-xs font-semibold text-[#52525B]">
              {subtitle}
            </p>
          ) : null}
        </div>
      </div>

      <div
        data-testid="session-xp-pill"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 border-[#18181B] bg-[#FEF08A] px-4 py-1.5 text-sm font-black text-[#854D0E] shadow-tactile-sm"
      >
        <Flame className="h-4 w-4 fill-current text-[#EA580C]" />
        <span className="font-mono whitespace-nowrap">
          {isCalculatingXp && xpEarned === 0
            ? 'Đang tính XP...'
            : `+${displayedXp.toLocaleString('vi-VN')} XP nhận được`}
        </span>
      </div>
    </div>
  );
}

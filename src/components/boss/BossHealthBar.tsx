'use client';

import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Flame, Skull } from 'lucide-react';

export interface BossDamagePopup {
  id: number;
  amount: number;
  isCrit: boolean;
}

interface BossHealthBarProps {
  bossName: string;
  currentHp: number;
  maxHp: number;
  hitKey: number;
  lastPopup: BossDamagePopup | null;
}

export function BossHealthBar({
  bossName,
  currentHp,
  maxHp,
  hitKey,
  lastPopup,
}: BossHealthBarProps) {
  const ratio =
    maxHp > 0
      ? Math.max(0, Math.min(100, Math.round((currentHp / maxHp) * 100)))
      : 0;
  const isEnraged = ratio > 0 && ratio < 30;

  return (
    <div className="relative pt-2">
      {/* Floating Damage Number placed cleanly ABOVE card so it never overlaps "/ Max HP" */}
      <AnimatePresence>
        {lastPopup ? (
          <motion.div
            key={lastPopup.id}
            initial={{ opacity: 0, y: 10, scale: 0.85 }}
            animate={{ opacity: 1, y: -10, scale: 1.06 }}
            exit={{ opacity: 0, y: -24 }}
            transition={{ duration: 0.6 }}
            data-testid="boss-damage-popup"
            className={`pointer-events-none absolute -top-3 left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-xl border-2 border-[#18181B] px-3 py-1 font-mono text-sm font-black shadow-tactile-sm ${
              lastPopup.isCrit
                ? 'bg-[#FFBE0B] text-[#18181B]'
                : 'bg-[#2563EB] text-white'
            }`}
          >
            {lastPopup.isCrit ? <Flame className="h-4 w-4 text-[#EA580C]" /> : null}
            <span>
              -{lastPopup.amount} HP{lastPopup.isCrit ? ' CRIT!' : ''}
            </span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <motion.div
        key={hitKey}
        initial={hitKey > 0 ? { x: -6 } : false}
        animate={hitKey > 0 ? { x: [0, -8, 8, -4, 4, 0] } : { x: 0 }}
        transition={{ duration: 0.32 }}
        data-testid="boss-health-bar"
        className={`relative overflow-hidden rounded-3xl border-2 border-[#18181B] p-4 shadow-tactile-lg sm:p-5 ${
          isEnraged ? 'bg-[#FFE4E6]' : 'bg-[#FFF1F3]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#F43F5E] text-white shadow-tactile-sm ${
                isEnraged ? 'animate-pulse' : ''
              }`}
            >
              <Skull className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-black text-[#18181B] sm:text-lg">
                  {bossName}
                </h2>
                <span
                  className={`rounded-full border-2 border-[#18181B] px-2.5 py-0.5 text-[10px] font-black uppercase ${
                    isEnraged
                      ? 'bg-[#F43F5E] text-white'
                      : 'bg-[#FFBE0B] text-[#18181B]'
                  }`}
                >
                  {isEnraged ? 'Cuồng Nộ (< 30% HP)' : 'Giai Đoạn 1'}
                </span>
              </div>
              <p className="text-xs font-medium text-[#3F3F46]">
                Trả lời đúng để tung đòn theo hệ số Combo · Sai sẽ bị Boss phá 1 Khiên!
              </p>
            </div>
          </div>

          <div className="text-right font-mono">
            <div
              data-testid="boss-hp-text"
              className="text-lg font-black text-[#18181B]"
            >
              {Math.max(0, currentHp)}{' '}
              <span className="text-xs font-bold text-[#52525B]">
                / {maxHp} HP
              </span>
            </div>
            <div className="text-[11px] font-black text-[#E11D48]">{ratio}%</div>
          </div>
        </div>

        {/* HP Track */}
        <div className="mt-3 h-4 w-full overflow-hidden rounded-full border-2 border-[#18181B] bg-white p-0.5">
          <motion.div
            className={`h-full rounded-full ${
              isEnraged ? 'bg-[#E11D48]' : 'bg-[#F43F5E]'
            }`}
            initial={false}
            animate={{ width: `${ratio}%` }}
            transition={{ type: 'spring', stiffness: 180, damping: 24 }}
          />
        </div>
      </motion.div>
    </div>
  );
}

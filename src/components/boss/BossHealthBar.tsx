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
  const ratio = maxHp > 0 ? Math.max(0, Math.min(100, Math.round((currentHp / maxHp) * 100))) : 0;
  const isEnraged = ratio > 0 && ratio < 30;

  return (
    <motion.div
      key={hitKey}
      initial={hitKey > 0 ? { x: -6 } : false}
      animate={hitKey > 0 ? { x: [0, -8, 8, -4, 4, 0] } : { x: 0 }}
      transition={{ duration: 0.32 }}
      data-testid="boss-health-bar"
      className={`relative overflow-hidden rounded-2xl border p-4 sm:p-5 ${
        isEnraged
          ? 'border-rose-500/75 bg-gradient-to-br from-[#2B1222] to-arena-surface shadow-fire-aura'
          : 'border-arena-coral/45 bg-gradient-to-br from-arena-surface to-[#24162F]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-11 w-11 items-center justify-center rounded-2xl ${
              isEnraged
                ? 'animate-pulse bg-rose-500/25 text-rose-300'
                : 'bg-arena-coral/20 text-arena-coral'
            }`}
          >
            <Skull className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-extrabold text-white sm:text-lg">
                {bossName}
              </h2>
              <span
                className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                  isEnraged
                    ? 'bg-rose-500 text-white'
                    : 'bg-arena-amber/20 text-arena-amber'
                }`}
              >
                {isEnraged ? 'Cuồng Nộ (< 30% HP)' : 'Giai Đoạn 1'}
              </span>
            </div>
            <p className="text-xs text-slate-300">
              Trả lời đúng để tung đòn theo hệ số Combo · Sai sẽ bị Boss phá 1 Khiên!
            </p>
          </div>
        </div>

        <div className="text-right font-mono">
          <div
            data-testid="boss-hp-text"
            className="text-lg font-extrabold text-white"
          >
            {Math.max(0, currentHp)}{' '}
            <span className="text-xs font-normal text-slate-400">
              / {maxHp} HP
            </span>
          </div>
          <div className="text-[11px] font-bold text-rose-300">{ratio}%</div>
        </div>
      </div>

      {/* HP Track */}
      <div className="mt-3 h-4 w-full overflow-hidden rounded-full border border-white/10 bg-arena-canvas p-0.5">
        <motion.div
          className={`h-full rounded-full ${
            isEnraged
              ? 'bg-gradient-to-r from-rose-600 via-arena-coral to-amber-400'
              : 'bg-gradient-to-r from-arena-electric via-arena-fire to-arena-coral'
          }`}
          initial={false}
          animate={{ width: `${ratio}%` }}
          transition={{ type: 'spring', stiffness: 180, damping: 24 }}
        />
      </div>

      {/* Floating Damage Number */}
      <AnimatePresence>
        {lastPopup ? (
          <motion.div
            key={lastPopup.id}
            initial={{ opacity: 0, y: 12, scale: 0.85 }}
            animate={{ opacity: 1, y: -18, scale: 1.08 }}
            exit={{ opacity: 0, y: -38 }}
            transition={{ duration: 0.7 }}
            data-testid="boss-damage-popup"
            className={`pointer-events-none absolute right-6 top-3 inline-flex items-center gap-1 rounded-xl border px-3 py-1 font-mono text-sm font-black shadow-lg ${
              lastPopup.isCrit
                ? 'border-amber-300 bg-gradient-to-r from-arena-fire to-arena-neonPink text-white'
                : 'border-sky-400/50 bg-arena-electric text-white'
            }`}
          >
            {lastPopup.isCrit ? <Flame className="h-4 w-4 text-amber-200" /> : null}
            <span>
              -{lastPopup.amount} HP{lastPopup.isCrit ? ' CRIT!' : ''}
            </span>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.div>
  );
}

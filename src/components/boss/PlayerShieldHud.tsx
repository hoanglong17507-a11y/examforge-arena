'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Flame, Shield, ShieldOff } from 'lucide-react';
import { getComboMultiplier } from '@/lib/engine/masteryCalculator';

interface PlayerShieldHudProps {
  shields: number;
  maxShields?: number;
  combo: number;
  score: number;
}

export function PlayerShieldHud({
  shields,
  maxShields = 3,
  combo,
  score,
}: PlayerShieldHudProps) {
  const multiplier = getComboMultiplier(combo);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#18181B] bg-white px-4 py-3 shadow-tactile-sm">
      <div className="flex items-center gap-2">
        <span className="text-xs font-black text-[#18181B]">Khiên bảo vệ:</span>
        <div
          data-testid="player-shields"
          className="flex items-center gap-1.5"
        >
          {Array.from({ length: maxShields }).map((_, idx) => {
            const intact = idx < shields;
            return (
              <motion.div
                key={idx}
                initial={false}
                animate={{ scale: intact ? 1 : 0.88, opacity: intact ? 1 : 0.45 }}
                className={`flex h-8 w-8 items-center justify-center rounded-xl border-2 border-[#18181B] ${
                  intact
                    ? 'bg-[#D1FAE5] text-[#059669]'
                    : 'bg-[#FFE4E6] text-[#E11D48]'
                }`}
              >
                {intact ? (
                  <Shield className="h-4 w-4" />
                ) : (
                  <ShieldOff className="h-4 w-4" />
                )}
              </motion.div>
            );
          })}
        </div>
        <span className="font-mono text-xs font-black text-[#52525B]">
          ({shields}/{maxShields})
        </span>
      </div>

      <div className="flex items-center gap-2">
        <span
          className={`inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] px-3 py-1 text-xs font-black ${
            combo >= 2
              ? 'bg-[#FFF0E6] text-[#EA580C]'
              : 'bg-[#FFFDF7] text-[#52525B]'
          }`}
        >
          <Flame className="h-3.5 w-3.5 fill-current text-[#EA580C]" />
          Combo {combo} ({multiplier}x DMG)
        </span>
        <span className="rounded-xl border-2 border-[#18181B] bg-[#FEF9C3] px-3 py-1 font-mono text-xs font-black text-[#854D0E]">
          {score} XP
        </span>
      </div>
    </div>
  );
}

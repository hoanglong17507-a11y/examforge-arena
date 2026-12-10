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
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-arena-border bg-arena-surface px-4 py-3">
      <div className="flex items-center gap-2">
        <span className="text-xs font-bold text-slate-300">Khiên bảo vệ:</span>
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
                className={`flex h-8 w-8 items-center justify-center rounded-xl border ${
                  intact
                    ? 'border-arena-emerald/60 bg-arena-emerald/15 text-arena-emerald'
                    : 'border-rose-500/40 bg-rose-950/40 text-rose-400'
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
        <span className="font-mono text-xs font-bold text-slate-300">
          ({shields}/{maxShields})
        </span>
      </div>

      <div className="flex items-center gap-2.5">
        <span
          className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1 text-xs font-extrabold ${
            combo >= 2
              ? 'border-arena-fire/60 bg-arena-fire/20 text-amber-200'
              : 'border-arena-border bg-arena-canvas text-slate-300'
          }`}
        >
          <Flame className="h-3.5 w-3.5 text-arena-fire" />
          Combo {combo} ({multiplier}x DMG)
        </span>
        <span className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-1 font-mono text-xs font-extrabold text-amber-200">
          {score} XP
        </span>
      </div>
    </div>
  );
}

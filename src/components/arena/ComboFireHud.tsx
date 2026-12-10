'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Flame, Pencil, Snowflake, Sparkles, Timer, Trophy } from 'lucide-react';
import { getComboMultiplier } from '@/lib/engine/masteryCalculator';

interface ComboFireHudProps {
  currentIndex: number;
  totalQuestions: number;
  score: number;
  combo: number;
  secondsLeft: number | null;
  isFrozen: boolean;
  isSuddenDeath?: boolean;
  onOpenEditor: () => void;
}

export function ComboFireHud({
  currentIndex,
  totalQuestions,
  score,
  combo,
  secondsLeft,
  isFrozen,
  isSuddenDeath = false,
  onOpenEditor,
}: ComboFireHudProps) {
  const multiplier = getComboMultiplier(combo);
  const progressPct =
    totalQuestions > 0
      ? Math.min(100, Math.round(((currentIndex + 1) / totalQuestions) * 100))
      : 0;
  const isFireActive = combo >= 2;

  return (
    <div
      className={`rounded-2xl border bg-arena-surface p-3.5 transition-shadow duration-300 sm:p-4 ${
        isFireActive
          ? 'border-arena-fire/70 shadow-fire-aura'
          : 'border-arena-border'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Question Progress */}
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-arena-elevated px-3 py-1.5 font-mono text-xs font-extrabold text-white">
            Câu {Math.min(currentIndex + 1, totalQuestions)}/{totalQuestions}
          </div>

          <motion.div
            key={combo}
            initial={{ scale: 0.85 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 18 }}
            data-testid="combo-badge"
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold ${
              isFireActive
                ? 'border-arena-fire/60 bg-gradient-to-r from-arena-fire/25 to-arena-neonPink/25 text-amber-200'
                : 'border-arena-border bg-arena-canvas text-slate-300'
            }`}
          >
            <Flame
              className={`h-4 w-4 ${
                isFireActive ? 'text-arena-fire' : 'text-slate-500'
              }`}
            />
            <span>Combo {combo}</span>
            <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[11px] text-arena-amber">
              {multiplier}x
            </span>
          </motion.div>
        </div>

        {/* Center: Timer */}
        {secondsLeft !== null ? (
          <div
            data-testid="arena-timer"
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 font-mono text-sm font-extrabold ${
              isFrozen
                ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                : secondsLeft <= 10
                  ? 'border-rose-500/70 bg-rose-500/20 text-rose-200 animate-pulse'
                  : 'border-arena-border bg-arena-canvas text-white'
            }`}
          >
            {isFrozen ? (
              <Snowflake className="h-4 w-4 text-cyan-300" />
            ) : (
              <Timer className="h-4 w-4 text-sky-300" />
            )}
            <span>
              {isSuddenDeath ? `Sprint ${secondsLeft}s` : `${secondsLeft}s`}
            </span>
            {isFrozen ? (
              <span className="text-[10px] font-bold uppercase">Đóng băng</span>
            ) : null}
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            Suy ngẫm sâu (Không giới hạn giờ)
          </div>
        )}

        {/* Right: Score + Quick Inline Edit */}
        <div className="flex items-center gap-2">
          <div
            data-testid="arena-score"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-1.5 font-mono text-xs font-extrabold text-amber-200"
          >
            <Trophy className="h-4 w-4 text-arena-amber" />
            <span>{score} điểm</span>
          </div>

          <button
            type="button"
            onClick={onOpenEditor}
            title="Sửa trực tiếp câu hỏi này (Phím E)"
            className="inline-flex items-center gap-1.5 rounded-xl border border-arena-border bg-arena-elevated px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-arena-electric hover:text-white"
          >
            <Pencil className="h-3.5 w-3.5 text-sky-300" />
            <span className="hidden sm:inline">Sửa trực tiếp</span>
            <kbd className="rounded bg-arena-canvas px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
              E
            </kbd>
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-arena-canvas">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            isFireActive
              ? 'bg-gradient-to-r from-arena-fire via-arena-neonPink to-arena-amber'
              : 'bg-gradient-to-r from-arena-electric to-arena-emerald'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </div>
  );
}

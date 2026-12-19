'use client';

import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Flame, Pencil, Snowflake, Sparkles, Timer, Trophy, Zap } from 'lucide-react';
import { getComboMultiplier } from '@/lib/engine/masteryCalculator';

export interface TimeDeltaPopup {
  id: number;
  text: '+5s' | '-3s';
}

interface ComboFireHudProps {
  currentIndex: number;
  totalQuestions: number;
  score: number;
  combo: number;
  secondsLeft: number | null;
  isFrozen: boolean;
  isSuddenDeath?: boolean;
  isBlitz?: boolean;
  timeDelta?: TimeDeltaPopup | null;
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
  isBlitz = false,
  timeDelta = null,
  onOpenEditor,
}: ComboFireHudProps) {
  const multiplier = getComboMultiplier(combo);
  const progressPct =
    totalQuestions > 0
      ? Math.min(100, Math.round(((currentIndex + 1) / totalQuestions) * 100))
      : 0;
  const isFireActive = combo >= 3;
  const isOnFire = combo >= 5;

  return (
    <div
      className={`rounded-2xl border-2 border-[#18181B] bg-white p-3.5 transition-shadow duration-300 sm:p-4 ${
        isOnFire
          ? 'ring-2 ring-[#F97316] shadow-fire-aura'
          : isFireActive
            ? 'shadow-fire-aura'
            : 'shadow-tactile'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Question Progress + Combo */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-xl border-2 border-[#18181B] bg-[#FFBE0B] px-3 py-1 font-mono text-xs font-black text-[#18181B]">
            {isBlitz
              ? `Câu ${currentIndex + 1}`
              : `Câu ${Math.min(currentIndex + 1, totalQuestions)}/${totalQuestions}`}
          </div>

          {isBlitz ? (
            <span
              data-testid="blitz-mode-tag"
              className="hidden rounded-xl border-2 border-[#18181B] bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-black text-[#065F46] sm:inline-flex"
            >
              60s · Bản chất &amp; Công thức
            </span>
          ) : null}

          <motion.div
            key={combo}
            initial={{ scale: 0.85 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 18 }}
            data-testid="combo-badge"
            className={`inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] px-2.5 py-1 text-xs font-black ${
              isOnFire
                ? 'bg-[#EA580C] text-white'
                : isFireActive
                  ? 'bg-[#FFF0E6] text-[#EA580C]'
                  : 'bg-[#FFFDF7] text-[#52525B]'
            }`}
          >
            <Flame
              className={`h-4 w-4 ${
                isOnFire
                  ? 'animate-bounce fill-current text-[#FFBE0B]'
                  : isFireActive
                    ? 'fill-current text-[#EA580C]'
                    : 'text-[#71717A]'
              }`}
            />
            <span>Combo {combo}</span>
            <span className="rounded border border-[#18181B] bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#18181B]">
              {multiplier}x
            </span>
          </motion.div>

          {isOnFire ? (
            <span
              data-testid="on-fire-badge"
              className="inline-flex animate-pulse items-center gap-1 rounded-full border-2 border-[#18181B] bg-[#FFBE0B] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#18181B]"
            >
              <Zap className="h-3 w-3 fill-current text-[#EA580C]" />
              ON FIRE!
            </span>
          ) : null}
        </div>

        {/* Center: Timer + Blitz Floating Time Delta */}
        {secondsLeft !== null ? (
          <div className="relative inline-flex items-center gap-1.5">
            <div
              data-testid="arena-timer"
              className={`inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] px-3 py-1 font-mono text-sm font-black ${
                isFrozen
                  ? 'bg-[#E0F2FE] text-[#0369A1]'
                  : secondsLeft <= 10
                    ? 'animate-pulse bg-[#FFE4E6] text-[#BE123C]'
                    : isBlitz
                      ? 'bg-[#FEF9C3] text-[#18181B]'
                      : 'bg-[#F4F4F5] text-[#18181B]'
              }`}
            >
              {isFrozen ? (
                <Snowflake className="h-4 w-4 text-[#0284C7]" />
              ) : isBlitz ? (
                <Zap className="h-4 w-4 text-[#EA580C]" />
              ) : (
                <Timer className="h-4 w-4 text-[#2563EB]" />
              )}
              <span>
                {isBlitz
                  ? `Blitz ${secondsLeft}s`
                  : isSuddenDeath
                    ? `Sprint ${secondsLeft}s`
                    : `${secondsLeft}s`}
              </span>
              {isFrozen ? (
                <span className="text-[10px] font-black uppercase">Đóng băng</span>
              ) : null}
            </div>

            <AnimatePresence>
              {timeDelta ? (
                <motion.span
                  key={timeDelta.id}
                  initial={{ opacity: 0, y: 8, scale: 0.85 }}
                  animate={{ opacity: 1, y: -12, scale: 1.08 }}
                  exit={{ opacity: 0, y: -22 }}
                  transition={{ duration: 0.45 }}
                  data-testid="time-delta-badge"
                  className={`pointer-events-none absolute -right-2 -top-4 z-20 rounded-full border-2 border-[#18181B] px-2 py-0.5 font-mono text-[11px] font-black shadow-tactile-sm ${
                    timeDelta.text === '+5s'
                      ? 'bg-[#10B981] text-[#18181B]'
                      : 'bg-[#F43F5E] text-white'
                  }`}
                >
                  {timeDelta.text}
                </motion.span>
              ) : null}
            </AnimatePresence>
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#D1FAE5] px-3 py-1 text-xs font-black text-[#065F46]">
            <Sparkles className="h-3.5 w-3.5" />
            Suy ngẫm sâu
          </div>
        )}

        {/* Right: Score + Quick Inline Edit */}
        <div className="flex items-center gap-2">
          <div
            data-testid="arena-score"
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#FEF9C3] px-3 py-1 font-mono text-xs font-black text-[#854D0E]"
          >
            <Trophy className="h-4 w-4 text-[#D97706]" />
            <span>{score} điểm</span>
          </div>

          <button
            type="button"
            onClick={onOpenEditor}
            title="Sửa trực tiếp câu hỏi này (Phím E)"
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-white px-3 py-1 text-xs font-black text-[#18181B] hover:bg-[#FEF3C7]"
          >
            <Pencil className="h-3.5 w-3.5 text-[#2563EB]" />
            <span className="hidden sm:inline">Sửa trực tiếp</span>
            <kbd className="rounded border border-[#18181B] bg-[#F4F4F5] px-1.5 py-0.5 font-mono text-[10px] text-[#18181B]">
              E
            </kbd>
          </button>
        </div>
      </div>

      {/* Tactile Progress Bar */}
      <div className="mt-3 h-3 w-full overflow-hidden rounded-full border-2 border-[#18181B] bg-[#F4F4F5]">
        <div
          className={`h-full transition-all duration-300 ${
            isBlitz
              ? 'bg-[#FFBE0B]'
              : isFireActive
                ? 'bg-[#EA580C]'
                : 'bg-[#10B981]'
          }`}
          style={{
            width: isBlitz
              ? `${Math.min(100, Math.round(((secondsLeft ?? 0) / 60) * 100))}%`
              : `${progressPct}%`,
          }}
        />
      </div>
    </div>
  );
}

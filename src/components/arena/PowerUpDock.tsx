'use client';

import React from 'react';
import { Lightbulb, Scissors, ShieldAlert, Snowflake, Zap } from 'lucide-react';
import type { PowerUpType, QuestionType } from '@/types/arena';

export interface PowerUpCharges {
  fifty_fifty: number;
  hint: number;
  freeze: number;
  double: number;
}

interface PowerUpDockProps {
  charges: PowerUpCharges;
  activeThisQuestion: PowerUpType[];
  questionType: QuestionType;
  hasTimer: boolean;
  submitted: boolean;
  onUsePowerUp: (type: PowerUpType) => void;
}

export function PowerUpDock({
  charges,
  activeThisQuestion,
  questionType,
  hasTimer,
  submitted,
  onUsePowerUp,
}: PowerUpDockProps) {
  const canFifty =
    !submitted &&
    questionType !== 'short_answer' &&
    questionType !== 'multi_choice' &&
    charges.fifty_fifty > 0 &&
    !activeThisQuestion.includes('fifty_fifty');

  const canHint =
    !submitted &&
    charges.hint > 0 &&
    !activeThisQuestion.includes('hint');

  const canFreeze =
    !submitted &&
    hasTimer &&
    charges.freeze > 0 &&
    !activeThisQuestion.includes('freeze');

  const canDouble =
    !submitted &&
    charges.double > 0 &&
    !activeThisQuestion.includes('double');

  const items: Array<{
    type: PowerUpType;
    label: string;
    shortcut?: string;
    icon: React.ComponentType<{ className?: string }>;
    charges: number;
    enabled: boolean;
    active: boolean;
    activeClass: string;
  }> = [
    {
      type: 'fifty_fifty',
      label: '50/50',
      icon: Scissors,
      charges: charges.fifty_fifty,
      enabled: canFifty,
      active: activeThisQuestion.includes('fifty_fifty'),
      activeClass: 'border-rose-400 bg-rose-500/20 text-rose-200',
    },
    {
      type: 'hint',
      label: 'Gợi ý bản chất',
      shortcut: 'H',
      icon: Lightbulb,
      charges: charges.hint,
      enabled: canHint,
      active: activeThisQuestion.includes('hint'),
      activeClass: 'border-amber-400 bg-amber-500/20 text-amber-200',
    },
    {
      type: 'freeze',
      label: 'Đóng băng giờ',
      icon: Snowflake,
      charges: charges.freeze,
      enabled: canFreeze,
      active: activeThisQuestion.includes('freeze'),
      activeClass: 'border-cyan-400 bg-cyan-500/20 text-cyan-200',
    },
    {
      type: 'double',
      label: 'Cược x2',
      icon: Zap,
      charges: charges.double,
      enabled: canDouble,
      active: activeThisQuestion.includes('double'),
      activeClass: 'border-emerald-400 bg-emerald-500/20 text-emerald-200',
    },
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-arena-border bg-arena-surface p-3">
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400">
        <ShieldAlert className="h-4 w-4 text-arena-amber" />
        Thẻ Quyền Năng:
      </span>

      <div className="flex flex-wrap items-center gap-2">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.type}
              type="button"
              disabled={!item.enabled}
              onClick={() => onUsePowerUp(item.type)}
              data-testid={`powerup-${item.type}`}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                item.active
                  ? item.activeClass
                  : item.enabled
                    ? 'border-arena-border bg-arena-elevated text-white hover:border-arena-electric'
                    : 'border-arena-border/50 bg-arena-canvas/50 text-slate-500 opacity-55'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
              {item.shortcut ? (
                <kbd className="rounded bg-black/30 px-1 font-mono text-[10px]">
                  {item.shortcut}
                </kbd>
              ) : null}
              <span className="rounded-full bg-black/30 px-1.5 py-0.5 font-mono text-[10px]">
                {item.charges}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

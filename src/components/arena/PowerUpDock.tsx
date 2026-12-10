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
      activeClass: 'border-[#18181B] bg-[#FFE4E6] text-[#BE123C]',
    },
    {
      type: 'hint',
      label: 'Gợi ý bản chất',
      shortcut: 'H',
      icon: Lightbulb,
      charges: charges.hint,
      enabled: canHint,
      active: activeThisQuestion.includes('hint'),
      activeClass: 'border-[#18181B] bg-[#FEF9C3] text-[#854D0E]',
    },
    {
      type: 'freeze',
      label: 'Đóng băng giờ',
      icon: Snowflake,
      charges: charges.freeze,
      enabled: canFreeze,
      active: activeThisQuestion.includes('freeze'),
      activeClass: 'border-[#18181B] bg-[#E0F2FE] text-[#0369A1]',
    },
    {
      type: 'double',
      label: 'Cược x2',
      icon: Zap,
      charges: charges.double,
      enabled: canDouble,
      active: activeThisQuestion.includes('double'),
      activeClass: 'border-[#18181B] bg-[#D1FAE5] text-[#065F46]',
    },
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#18181B] bg-white p-3 shadow-tactile-sm">
      <span className="inline-flex items-center gap-1.5 text-xs font-black text-[#18181B]">
        <ShieldAlert className="h-4 w-4 text-[#EA580C]" />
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
              className={`inline-flex items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-xs font-extrabold transition ${
                item.active
                  ? item.activeClass
                  : item.enabled
                    ? 'border-[#18181B] bg-[#FFFDF7] text-[#18181B] shadow-tactile-sm hover:bg-[#EFF6FF] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none'
                    : 'border-[#D4D4D8] bg-[#F4F4F5] text-[#71717A] opacity-60'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
              {item.shortcut ? (
                <kbd className="rounded border border-[#18181B]/30 bg-white px-1 font-mono text-[10px]">
                  {item.shortcut}
                </kbd>
              ) : null}
              <span className="rounded-full border border-[#18181B]/30 bg-white px-1.5 py-0.5 font-mono text-[10px] font-black text-[#18181B]">
                {item.charges}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, XCircle } from 'lucide-react';
import { AcademicMarkdown } from '@/components/academic/AcademicMarkdown';
import type { OptionId, QuestionOption, QuestionType } from '@/types/arena';

interface QuizizzOptionGridProps {
  type: Exclude<QuestionType, 'short_answer'>;
  options: QuestionOption[];
  selectedIds: OptionId[];
  correctIds: OptionId[];
  eliminatedIds: OptionId[];
  submitted: boolean;
  onToggleOption: (id: OptionId) => void;
  onSubmitMulti?: () => void;
}

const OPTION_STYLES: Record<
  OptionId,
  {
    base: string;
    keyBadge: string;
    shortcutNumber: string;
  }
> = {
  A: {
    base: 'bg-[#FFF1F3] border-[#18181B] border-b-[#E11D48] text-[#18181B]',
    keyBadge: 'bg-[#F43F5E] text-white border-[#18181B]',
    shortcutNumber: '1',
  },
  B: {
    base: 'bg-[#EFF6FF] border-[#18181B] border-b-[#1D4ED8] text-[#18181B]',
    keyBadge: 'bg-[#2563EB] text-white border-[#18181B]',
    shortcutNumber: '2',
  },
  C: {
    base: 'bg-[#FFFBEB] border-[#18181B] border-b-[#D97706] text-[#18181B]',
    keyBadge: 'bg-[#F59E0B] text-[#18181B] border-[#18181B]',
    shortcutNumber: '3',
  },
  D: {
    base: 'bg-[#ECFDF5] border-[#18181B] border-b-[#059669] text-[#18181B]',
    keyBadge: 'bg-[#10B981] text-[#18181B] border-[#18181B]',
    shortcutNumber: '4',
  },
};

export function QuizizzOptionGrid({
  type,
  options,
  selectedIds,
  correctIds,
  eliminatedIds,
  submitted,
  onToggleOption,
  onSubmitMulti,
}: QuizizzOptionGridProps) {
  return (
    <div className="space-y-3">
      <div
        className={`grid gap-3.5 ${
          type === 'spot_the_error'
            ? 'grid-cols-1'
            : 'grid-cols-1 md:grid-cols-2'
        }`}
      >
        {options.map((opt) => {
          const style = OPTION_STYLES[opt.id];
          const isEliminated = eliminatedIds.includes(opt.id);
          const isSelected = selectedIds.includes(opt.id);
          const isCorrect = correctIds.includes(opt.id);

          let cardClass = `${style.base} border-2 border-b-[5px] hover:-translate-y-0.5`;
          if (submitted) {
            if (isCorrect) {
              cardClass =
                'bg-[#D1FAE5] border-2 border-[#18181B] border-b-[5px] border-b-[#059669] ring-2 ring-[#10B981] text-[#18181B]';
            } else if (isSelected && !isCorrect) {
              cardClass =
                'bg-[#FFE4E6] border-2 border-[#18181B] border-b-[5px] border-b-[#E11D48] ring-2 ring-[#F43F5E] text-[#18181B]';
            } else {
              cardClass =
                'bg-white border-2 border-[#D4D4D8] border-b-[4px] border-b-[#D4D4D8] text-[#52525B] opacity-55';
            }
          } else if (isSelected) {
            cardClass = `${style.base} border-2 border-b-[5px] ring-4 ring-[#2563EB]/40 shadow-tactile-sm`;
          }

          return (
            <motion.button
              key={opt.id}
              type="button"
              disabled={submitted || isEliminated}
              whileTap={!submitted && !isEliminated ? { scale: 0.98 } : undefined}
              onClick={() => onToggleOption(opt.id)}
              data-testid={`option-${opt.id}`}
              className={`group relative flex min-h-[60px] w-full items-start gap-3 rounded-2xl p-4 text-left transition active:translate-y-[2px] disabled:cursor-default disabled:active:translate-y-0 ${cardClass} ${
                isEliminated ? 'pointer-events-none opacity-25 line-through' : ''
              }`}
            >
              <div
                className={`flex shrink-0 items-center gap-1 rounded-xl border-2 px-2.5 py-1 font-mono text-xs font-black ${style.keyBadge}`}
              >
                <span>{opt.id}</span>
                <span className="opacity-75">· {style.shortcutNumber}</span>
              </div>

              <div className="min-w-0 flex-1 text-sm font-semibold text-[#18181B]">
                <AcademicMarkdown
                  content={opt.contentLatex}
                  showWarningBadge={false}
                />
              </div>

              {submitted ? (
                <div className="shrink-0 pt-0.5">
                  {isCorrect ? (
                    <CheckCircle2 className="h-5 w-5 text-[#059669]" />
                  ) : isSelected ? (
                    <XCircle className="h-5 w-5 text-[#E11D48]" />
                  ) : null}
                </div>
              ) : null}
            </motion.button>
          );
        })}
      </div>

      {type === 'multi_choice' && !submitted ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] px-4 py-2.5">
          <span className="text-xs font-bold text-[#52525B]">
            Đã chọn{' '}
            <strong className="font-mono text-[#18181B]">
              {selectedIds.length}
            </strong>{' '}
            phương án (câu hỏi nhiều đáp án đúng)
          </span>
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={onSubmitMulti}
            className="rounded-xl border-2 border-[#18181B] bg-[#2563EB] px-4 py-2 text-xs font-black text-white shadow-tactile-sm transition active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50"
          >
            Chốt Đáp Án (Enter)
          </button>
        </div>
      ) : null}
    </div>
  );
}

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
    base: 'bg-arena-coral border-arena-coralDark text-white',
    keyBadge: 'bg-black/25 text-white border-white/25',
    shortcutNumber: '1',
  },
  B: {
    base: 'bg-arena-electric border-arena-electricDark text-white',
    keyBadge: 'bg-black/25 text-white border-white/25',
    shortcutNumber: '2',
  },
  C: {
    base: 'bg-arena-amber border-arena-amberDark text-[#0B1020]',
    keyBadge: 'bg-[#0B1020]/15 text-[#0B1020] border-[#0B1020]/25',
    shortcutNumber: '3',
  },
  D: {
    base: 'bg-arena-emerald border-arena-emeraldDark text-[#0B1020]',
    keyBadge: 'bg-[#0B1020]/15 text-[#0B1020] border-[#0B1020]/25',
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
  const isDarkText = (id: OptionId) => id === 'C' || id === 'D';

  return (
    <div className="space-y-3">
      <div
        className={`grid gap-3 ${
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

          let ringClass = '';
          if (submitted) {
            if (isCorrect) {
              ringClass = 'ring-4 ring-emerald-300 brightness-105';
            } else if (isSelected && !isCorrect) {
              ringClass = 'ring-4 ring-rose-300 opacity-90';
            } else {
              ringClass = 'opacity-45';
            }
          } else if (isSelected) {
            ringClass = 'ring-4 ring-white shadow-xl';
          }

          return (
            <motion.button
              key={opt.id}
              type="button"
              disabled={submitted || isEliminated}
              whileTap={!submitted && !isEliminated ? { scale: 0.98 } : undefined}
              onClick={() => onToggleOption(opt.id)}
              data-testid={`option-${opt.id}`}
              className={`group relative flex min-h-[56px] w-full items-start gap-3 rounded-2xl border-b-4 p-4 text-left transition active:translate-y-1 disabled:cursor-default disabled:active:translate-y-0 ${
                style.base
              } ${ringClass} ${
                isEliminated ? 'pointer-events-none opacity-20 line-through' : ''
              }`}
            >
              <div
                className={`flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-1 font-mono text-xs font-extrabold ${style.keyBadge}`}
              >
                <span>{opt.id}</span>
                <span className="opacity-65">· {style.shortcutNumber}</span>
              </div>

              <div
                className={`min-w-0 flex-1 text-sm font-semibold ${
                  isDarkText(opt.id)
                    ? '[&_.academic-markdown]:text-[#0B1020] [&_strong]:text-[#0B1020]'
                    : '[&_.academic-markdown]:text-white'
                }`}
              >
                <AcademicMarkdown
                  content={opt.contentLatex}
                  showWarningBadge={false}
                />
              </div>

              {submitted ? (
                <div className="shrink-0 pt-0.5">
                  {isCorrect ? (
                    <CheckCircle2
                      className={`h-5 w-5 ${
                        isDarkText(opt.id) ? 'text-[#0B1020]' : 'text-white'
                      }`}
                    />
                  ) : isSelected ? (
                    <XCircle
                      className={`h-5 w-5 ${
                        isDarkText(opt.id) ? 'text-[#0B1020]' : 'text-white'
                      }`}
                    />
                  ) : null}
                </div>
              ) : null}
            </motion.button>
          );
        })}
      </div>

      {type === 'multi_choice' && !submitted ? (
        <div className="flex items-center justify-between rounded-xl border border-arena-border bg-arena-surface/80 px-4 py-2.5">
          <span className="text-xs text-slate-300">
            Đã chọn{' '}
            <strong className="font-mono text-white">
              {selectedIds.length}
            </strong>{' '}
            phương án (câu hỏi nhiều đáp án đúng)
          </span>
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={onSubmitMulti}
            className="rounded-xl border-b-4 border-arena-electricDark bg-arena-electric px-4 py-2 text-xs font-extrabold text-white transition active:translate-y-0.5 disabled:opacity-50"
          >
            Chốt Đáp Án (Enter)
          </button>
        </div>
      ) : null}
    </div>
  );
}

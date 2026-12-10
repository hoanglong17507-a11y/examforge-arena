'use client';

import React from 'react';
import {
  Brain,
  CheckCircle2,
  FileText,
  Lightbulb,
  Send,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { AcademicMarkdown } from '@/components/academic/AcademicMarkdown';
import { QuizizzOptionGrid } from '@/components/arena/QuizizzOptionGrid';
import type { OptionId, QuestionRecord, QuestionType } from '@/types/arena';

const TYPE_LABEL: Record<QuestionType, string> = {
  single_choice: 'Trắc nghiệm 1 đáp án',
  multi_choice: 'Chọn nhiều đáp án đúng',
  short_answer: 'Điền kết quả số / biểu thức',
  spot_the_error: 'Tìm bước giải bắt đầu sai',
};

const QUICK_MATH_TOKENS = ['π', '√', '/', '-', '.'];

interface QuizCardProps {
  question: QuestionRecord;
  topicTitle?: string;
  selectedIds: OptionId[];
  shortAnswerText: string;
  eliminatedIds: OptionId[];
  showHint: boolean;
  submitted: boolean;
  isCorrect: boolean | null;
  pointsAwarded: number;
  doubleActive: boolean;
  onToggleOption: (id: OptionId) => void;
  onShortAnswerChange: (val: string) => void;
  onSubmitAnswer: () => void;
  onOpenEditor: () => void;
  onOpenSource?: () => void;
}

export function QuizCard({
  question,
  topicTitle,
  selectedIds,
  shortAnswerText,
  eliminatedIds,
  showHint,
  submitted,
  isCorrect,
  pointsAwarded,
  doubleActive,
  onToggleOption,
  onShortAnswerChange,
  onSubmitAnswer,
  onOpenEditor,
  onOpenSource,
}: QuizCardProps) {
  return (
    <div className="space-y-4 rounded-2xl border border-arena-border bg-arena-surface p-5 shadow-arena-glow sm:p-6">
      {/* Meta Badges */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {topicTitle ? (
            <span className="rounded-lg bg-arena-elevated px-2.5 py-1 text-[11px] font-semibold text-sky-200">
              {topicTitle}
            </span>
          ) : null}
          <span className="rounded-lg border border-arena-border bg-arena-canvas px-2.5 py-1 text-[11px] font-bold text-slate-200">
            {TYPE_LABEL[question.type]}
          </span>
          <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-300">
            Mức {question.difficulty}
          </span>
          {question.isFeynmanCheck ? (
            <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
              <Brain className="h-3.5 w-3.5" />
              Feynman Intuition
            </span>
          ) : null}
          {question.sourcePage && onOpenSource ? (
            <button
              type="button"
              onClick={onOpenSource}
              data-testid="source-grounding-badge"
              className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/10 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:border-sky-300 hover:bg-sky-500/20"
            >
              <FileText className="h-3.5 w-3.5" />
              Trang {question.sourcePage}
              {question.sourceSection ? ` · ${question.sourceSection}` : ''}
            </button>
          ) : null}
        </div>

        {doubleActive ? (
          <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-extrabold text-emerald-200">
            <Sparkles className="h-3.5 w-3.5" />
            Đang cược x2
          </span>
        ) : null}
      </div>

      {/* Question Stem */}
      <div className="rounded-2xl border border-arena-border bg-arena-canvas/75 p-4 text-base leading-relaxed">
        <AcademicMarkdown
          content={question.stemLatex}
          onQuickEdit={onOpenEditor}
        />
      </div>

      {/* Intuition Hint */}
      {showHint && question.intuitionHintLatex ? (
        <div
          data-testid="intuition-hint-box"
          className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3.5 text-xs text-amber-100"
        >
          <div className="mb-1 flex items-center gap-1.5 font-bold text-amber-300">
            <Lightbulb className="h-4 w-4" />
            Gợi ý bản chất (không lộ đáp án):
          </div>
          <AcademicMarkdown
            content={question.intuitionHintLatex}
            showWarningBadge={false}
          />
        </div>
      ) : null}

      {/* Answer Interaction Area */}
      {question.type === 'short_answer' ? (
        <div className="space-y-3 rounded-2xl border border-arena-border bg-arena-canvas/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="short-answer-input"
              className="text-xs font-bold text-slate-300"
            >
              Nhập giá trị số hoặc biểu thức ngắn
              {question.shortAnswerSpec?.unit ? (
                <span className="ml-1.5 rounded bg-arena-elevated px-2 py-0.5 font-mono text-sky-300">
                  Đơn vị SI: {question.shortAnswerSpec.unit}
                </span>
              ) : null}
            </label>

            <div className="flex items-center gap-1">
              {QUICK_MATH_TOKENS.map((tok) => (
                <button
                  key={tok}
                  type="button"
                  disabled={submitted}
                  onClick={() => onShortAnswerChange(`${shortAnswerText}${tok}`)}
                  className="rounded-lg border border-arena-border bg-arena-surface px-2.5 py-1 font-mono text-xs font-bold text-slate-200 hover:border-arena-electric disabled:opacity-50"
                >
                  {tok}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              id="short-answer-input"
              type="text"
              value={shortAnswerText}
              disabled={submitted}
              onChange={(e) => onShortAnswerChange(e.target.value)}
              placeholder="Ví dụ: 4 hoặc 1.8 hoặc 2/3..."
              className="flex-1 rounded-xl border border-arena-border bg-arena-surface px-4 py-3 font-mono text-base font-bold text-white placeholder-slate-500 focus:border-arena-electric focus:outline-none disabled:opacity-75"
            />
            {!submitted ? (
              <button
                type="button"
                disabled={!shortAnswerText.trim()}
                onClick={onSubmitAnswer}
                className="inline-flex items-center justify-center gap-2 rounded-xl border-b-4 border-arena-emeraldDark bg-arena-emerald px-5 py-3 text-sm font-extrabold text-arena-canvas transition active:translate-y-0.5 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                Nộp Đáp Án (Enter)
              </button>
            ) : null}
          </div>

          {submitted && question.shortAnswerSpec ? (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              <strong>Đáp án chuẩn:</strong>{' '}
              <span className="font-mono font-bold">
                {question.shortAnswerSpec.acceptedTexts[0] ??
                  question.shortAnswerSpec.numericValue}
              </span>
              {question.shortAnswerSpec.unit
                ? ` ${question.shortAnswerSpec.unit}`
                : ''}
              {question.shortAnswerSpec.tolerance !== undefined
                ? ` (dung sai ±${question.shortAnswerSpec.tolerance})`
                : ''}
            </div>
          ) : null}
        </div>
      ) : (
        <QuizizzOptionGrid
          type={question.type}
          options={question.options}
          selectedIds={selectedIds}
          correctIds={question.correctOptionIds}
          eliminatedIds={eliminatedIds}
          submitted={submitted}
          onToggleOption={onToggleOption}
          onSubmitMulti={onSubmitAnswer}
        />
      )}

      {/* Result Banner */}
      {submitted && isCorrect !== null ? (
        <div
          data-testid="answer-result-banner"
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm font-bold ${
            isCorrect
              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
              : 'border-rose-500/50 bg-rose-500/15 text-rose-200'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {isCorrect ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-300" />
            ) : (
              <XCircle className="h-5 w-5 text-rose-300" />
            )}
            {isCorrect
              ? 'Chính xác tuyệt đối!'
              : `Chưa chính xác (${question.trapCategory})`}
          </span>
          <span className="font-mono text-xs">
            {pointsAwarded >= 0 ? `+${pointsAwarded}` : pointsAwarded} điểm
          </span>
        </div>
      ) : null}
    </div>
  );
}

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
import { CONCEPT_STAGE_META } from '@/lib/engine/conceptArcEngine';
import type {
  ConceptStage,
  OptionId,
  QuestionRecord,
  QuestionType,
} from '@/types/arena';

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
  xpRewardNote?: string | null;
  doubleActive: boolean;
  conceptStage?: ConceptStage;
  conceptTakeawayLatex?: string;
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
  xpRewardNote,
  doubleActive,
  conceptStage,
  conceptTakeawayLatex,
  onToggleOption,
  onShortAnswerChange,
  onSubmitAnswer,
  onOpenEditor,
  onOpenSource,
}: QuizCardProps) {
  return (
    <div className="space-y-4 rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile-lg sm:p-7">
      {/* Meta Badges */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {topicTitle ? (
            <span className="rounded-lg border border-[#18181B] bg-[#18181B] px-2.5 py-1 text-[11px] font-black text-white">
              {topicTitle}
            </span>
          ) : null}
          <span className="rounded-lg border border-[#18181B] bg-[#F4F4F5] px-2.5 py-1 text-[11px] font-extrabold text-[#18181B]">
            {TYPE_LABEL[question.type]}
          </span>
          <span className="rounded-lg border border-[#18181B] bg-[#FFE4E6] px-2.5 py-1 text-[11px] font-black text-[#BE123C]">
            Mức {question.difficulty}
          </span>
          {conceptStage ? (
            <span
              data-testid="card-concept-stage-badge"
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-black ${CONCEPT_STAGE_META[conceptStage].badgeClass}`}
            >
              {CONCEPT_STAGE_META[conceptStage].stepNum}.{' '}
              {CONCEPT_STAGE_META[conceptStage].label}
            </span>
          ) : null}
          {question.isFeynmanCheck ? (
            <span className="inline-flex items-center gap-1 rounded-lg border border-[#18181B] bg-[#D1FAE5] px-2.5 py-1 text-[11px] font-black text-[#065F46]">
              <Brain className="h-3.5 w-3.5" />
              Feynman Intuition
            </span>
          ) : null}
          {question.sourcePage && onOpenSource ? (
            <button
              type="button"
              onClick={onOpenSource}
              data-testid="source-grounding-badge"
              className="inline-flex items-center gap-1 rounded-lg border-2 border-[#18181B] bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-black text-[#1D4ED8] hover:bg-[#DBEAFE]"
            >
              <FileText className="h-3.5 w-3.5" />
              Trang {question.sourcePage}
              {question.sourceSection ? ` · ${question.sourceSection}` : ''}
            </button>
          ) : null}
        </div>

        {doubleActive ? (
          <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#18181B] bg-[#D1FAE5] px-2.5 py-0.5 text-[11px] font-black text-[#065F46]">
            <Sparkles className="h-3.5 w-3.5" />
            Đang cược x2
          </span>
        ) : null}
      </div>

      {/* Question Stem */}
      <div className="rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4 text-base leading-relaxed text-[#18181B]">
        <AcademicMarkdown
          content={question.stemLatex}
          onQuickEdit={onOpenEditor}
        />
      </div>

      {/* Intuition Hint */}
      {showHint && question.intuitionHintLatex ? (
        <div
          data-testid="intuition-hint-box"
          className="rounded-2xl border-2 border-[#18181B] bg-[#FEF9C3] p-4 text-xs text-[#18181B]"
        >
          <div className="mb-1 flex items-center gap-1.5 font-black text-[#854D0E]">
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
        <div className="space-y-3 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="short-answer-input"
              className="text-xs font-extrabold text-[#18181B]"
            >
              Nhập giá trị số hoặc biểu thức ngắn
              {question.shortAnswerSpec?.unit ? (
                <span className="ml-1.5 rounded border border-[#18181B] bg-[#EFF6FF] px-2 py-0.5 font-mono text-[#1D4ED8]">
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
                  className="rounded-lg border-2 border-[#18181B] bg-white px-2.5 py-1 font-mono text-xs font-black text-[#18181B] hover:bg-[#EFF6FF] disabled:opacity-50"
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
              className="flex-1 rounded-xl border-2 border-[#18181B] bg-white px-4 py-3 font-mono text-base font-black text-[#18181B] placeholder-[#71717A] focus:outline-none focus:ring-2 focus:ring-[#2563EB] disabled:opacity-75"
            />
            {!submitted ? (
              <button
                type="button"
                disabled={!shortAnswerText.trim()}
                onClick={onSubmitAnswer}
                className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#18181B] bg-[#10B981] px-5 py-3 text-sm font-black text-[#18181B] shadow-tactile-sm transition active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                Nộp Đáp Án (Enter)
              </button>
            ) : null}
          </div>

          {submitted && question.shortAnswerSpec ? (
            <div className="rounded-xl border-2 border-[#18181B] bg-[#D1FAE5] p-3 text-xs font-bold text-[#065F46]">
              <strong>Đáp án chuẩn:</strong>{' '}
              <span className="font-mono font-black">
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
          className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#18181B] px-4 py-3 text-sm font-black ${
            isCorrect
              ? 'bg-[#D1FAE5] text-[#065F46]'
              : 'bg-[#FFE4E6] text-[#9F1239]'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {isCorrect ? (
              <CheckCircle2 className="h-5 w-5 text-[#059669]" />
            ) : (
              <XCircle className="h-5 w-5 text-[#E11D48]" />
            )}
            {isCorrect
              ? 'Chính xác tuyệt đối!'
              : `Chưa chính xác (${question.trapCategory})`}
          </span>
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <span>
              {pointsAwarded >= 0 ? `+${pointsAwarded}` : pointsAwarded} điểm
            </span>
            {xpRewardNote ? (
              <span className="rounded-lg border border-[#18181B] bg-[#FEF9C3] px-2 py-0.5 text-[11px] font-black text-[#854D0E]">
                {xpRewardNote}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* One-line Concept Takeaway */}
      {submitted && isCorrect !== null && conceptTakeawayLatex ? (
        <div
          data-testid="concept-takeaway-banner"
          className={`flex items-start gap-2 rounded-2xl border-2 border-[#18181B] px-4 py-3 text-xs leading-relaxed text-[#18181B] ${
            isCorrect ? 'bg-[#ECFDF5]' : 'bg-[#FEF9C3]'
          }`}
        >
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
          <div className="min-w-0 flex-1">
            <span className="mr-1.5 font-black uppercase tracking-wide text-[#18181B]">
              Chốt bản chất:
            </span>
            <AcademicMarkdown
              content={conceptTakeawayLatex}
              showWarningBadge={false}
              className="inline"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

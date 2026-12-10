'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Pencil,
  Save,
  X,
} from 'lucide-react';
import { db } from '@/lib/db/dexie';
import { scheduleBackgroundCloudSync } from '@/lib/cloud/syncEngine';
import { AcademicMarkdown } from '@/components/academic/AcademicMarkdown';
import { sanitizeLatexMarkdown } from '@/lib/math/latexSanitizer';
import { soundEngine } from '@/lib/audio/soundEngine';
import type {
  DifficultyTier,
  OptionId,
  QuestionOption,
  QuestionRecord,
  QuestionType,
} from '@/types/arena';

interface InlineQuestionEditorProps {
  question: QuestionRecord | null;
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (updated: QuestionRecord) => void;
}

const DEFAULT_OPTIONS: QuestionOption[] = [
  { id: 'A', contentLatex: '', trapDiagnosis: '' },
  { id: 'B', contentLatex: '', trapDiagnosis: '' },
  { id: 'C', contentLatex: '', trapDiagnosis: '' },
  { id: 'D', contentLatex: '', trapDiagnosis: '' },
];

export function InlineQuestionEditor({
  question,
  isOpen,
  onClose,
  onSaved,
}: InlineQuestionEditorProps) {
  const [stemLatex, setStemLatex] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyTier>(2);
  const [type, setType] = useState<QuestionType>('single_choice');
  const [trapCategory, setTrapCategory] = useState('');
  const [isFeynmanCheck, setIsFeynmanCheck] = useState(false);
  const [intuitionHintLatex, setIntuitionHintLatex] = useState('');
  const [options, setOptions] = useState<QuestionOption[]>(DEFAULT_OPTIONS);
  const [correctOptionIds, setCorrectOptionIds] = useState<OptionId[]>(['A']);
  const [numericValueStr, setNumericValueStr] = useState('');
  const [toleranceStr, setToleranceStr] = useState('0.05');
  const [unit, setUnit] = useState('');
  const [acceptedTextsStr, setAcceptedTextsStr] = useState('');
  const [stepByStepSolutionLatex, setStepByStepSolutionLatex] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen || !question) return;
    setStemLatex(question.stemLatex);
    setDifficulty(question.difficulty);
    setType(question.type);
    setTrapCategory(question.trapCategory);
    setIsFeynmanCheck(question.isFeynmanCheck);
    setIntuitionHintLatex(question.intuitionHintLatex);
    setOptions(
      question.options.length === 4 ? question.options : DEFAULT_OPTIONS
    );
    setCorrectOptionIds(
      question.correctOptionIds.length > 0 ? question.correctOptionIds : ['A']
    );
    setNumericValueStr(
      question.shortAnswerSpec?.numericValue !== undefined
        ? String(question.shortAnswerSpec.numericValue)
        : ''
    );
    setToleranceStr(
      question.shortAnswerSpec?.tolerance !== undefined
        ? String(question.shortAnswerSpec.tolerance)
        : '0.05'
    );
    setUnit(question.shortAnswerSpec?.unit ?? '');
    setAcceptedTextsStr(
      question.shortAnswerSpec?.acceptedTexts.join(', ') ?? ''
    );
    setStepByStepSolutionLatex(question.stepByStepSolutionLatex);
  }, [isOpen, question]);

  if (!isOpen || !question) return null;

  const updateOptionField = (
    idx: number,
    field: 'contentLatex' | 'trapDiagnosis',
    val: string
  ) => {
    setOptions((prev) =>
      prev.map((opt, i) => (i === idx ? { ...opt, [field]: val } : opt))
    );
  };

  const toggleCorrectId = (id: OptionId) => {
    if (type === 'multi_choice') {
      setCorrectOptionIds((prev) =>
        prev.includes(id)
          ? prev.length > 1
            ? prev.filter((x) => x !== id)
            : prev
          : [...prev, id]
      );
    } else {
      setCorrectOptionIds([id]);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const parsedNum = numericValueStr.trim()
        ? Number(numericValueStr.trim())
        : undefined;
      const parsedTol = toleranceStr.trim()
        ? Number(toleranceStr.trim())
        : undefined;
      const cleanTexts = acceptedTextsStr
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const updated: QuestionRecord = {
        ...question,
        type,
        difficulty,
        trapCategory: trapCategory.trim() || question.trapCategory,
        isFeynmanCheck,
        stemLatex: sanitizeLatexMarkdown(stemLatex),
        intuitionHintLatex: sanitizeLatexMarkdown(intuitionHintLatex),
        options:
          type === 'short_answer'
            ? []
            : options.map((opt) => ({
                ...opt,
                contentLatex: sanitizeLatexMarkdown(opt.contentLatex),
                trapDiagnosis: sanitizeLatexMarkdown(opt.trapDiagnosis),
              })),
        correctOptionIds: type === 'short_answer' ? [] : correctOptionIds,
        shortAnswerSpec:
          type === 'short_answer'
            ? {
                numericValue: Number.isFinite(parsedNum) ? parsedNum : undefined,
                tolerance: Number.isFinite(parsedTol) ? parsedTol : 0.05,
                unit: unit.trim() || undefined,
                acceptedTexts:
                  cleanTexts.length > 0
                    ? cleanTexts
                    : numericValueStr.trim()
                      ? [numericValueStr.trim()]
                      : [],
              }
            : undefined,
        stepByStepSolutionLatex: sanitizeLatexMarkdown(stepByStepSolutionLatex),
        manuallyEdited: true,
        updatedAt: Date.now(),
      };

      await db.questions.put(updated);
      scheduleBackgroundCloudSync();
      soundEngine.playCorrect(2);
      onSaved?.(updated);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/60 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Trình sửa câu hỏi trực tiếp với Live KaTeX Preview"
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border-2 border-[#18181B] bg-white shadow-tactile-lg">
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-[#18181B] bg-[#FFFDF7] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#2563EB] text-white shadow-tactile-sm">
              <Pencil className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-black text-[#18181B] sm:text-base">
                Inline Live Studio — Sửa Trực Tiếp &amp; Xem Trước KaTeX
              </h2>
              <p className="font-mono text-[11px] font-semibold text-[#52525B]">
                ID: {question.id} · Lưu trực tiếp vào IndexedDB
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng trình sửa"
            className="rounded-xl border-2 border-[#18181B] bg-white p-1.5 text-[#18181B] hover:bg-[#F4F4F5]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 50/50 Split Body */}
        <form
          onSubmit={handleSave}
          className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-2"
        >
          {/* Left Pane: Form Editor */}
          <div className="space-y-4 overflow-y-auto border-b-2 border-[#18181B] bg-white p-5 lg:border-b-0 lg:border-r-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-black text-[#18181B]">
                  Độ khó
                </label>
                <select
                  value={difficulty}
                  onChange={(e) =>
                    setDifficulty(Number(e.target.value) as DifficultyTier)
                  }
                  className="w-full rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs font-semibold text-[#18181B]"
                >
                  <option value={1}>Mức 1 · Bản chất</option>
                  <option value={2}>Mức 2 · Giải nhanh</option>
                  <option value={3}>Mức 3 · Bẫy cuối kì</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-black text-[#18181B]">
                  Nhãn phân loại bẫy
                </label>
                <input
                  type="text"
                  value={trapCategory}
                  onChange={(e) => setTrapCategory(e.target.value)}
                  className="w-full rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs font-semibold text-[#18181B]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="inline-editor-stem"
                className="mb-1 block text-xs font-black text-[#18181B]"
              >
                Đề bài (Markdown + KaTeX)
              </label>
              <textarea
                id="inline-editor-stem"
                rows={4}
                value={stemLatex}
                onChange={(e) => setStemLatex(e.target.value)}
                className="w-full rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] p-3 font-mono text-xs text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-black text-[#18181B]">
                Gợi ý bản chất (Intuition Hint)
              </label>
              <textarea
                rows={2}
                value={intuitionHintLatex}
                onChange={(e) => setIntuitionHintLatex(e.target.value)}
                className="w-full rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] p-2.5 font-mono text-xs text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            {type === 'short_answer' ? (
              <div className="grid grid-cols-2 gap-3 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-3">
                <div>
                  <label className="mb-1 block text-[11px] font-black text-[#18181B]">
                    Giá trị số chuẩn
                  </label>
                  <input
                    type="text"
                    value={numericValueStr}
                    onChange={(e) => setNumericValueStr(e.target.value)}
                    className="w-full rounded-lg border-2 border-[#18181B] bg-white px-2.5 py-1.5 font-mono text-xs text-[#18181B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-black text-[#18181B]">
                    Dung sai (±)
                  </label>
                  <input
                    type="text"
                    value={toleranceStr}
                    onChange={(e) => setToleranceStr(e.target.value)}
                    className="w-full rounded-lg border-2 border-[#18181B] bg-white px-2.5 py-1.5 font-mono text-xs text-[#18181B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-black text-[#18181B]">
                    Đơn vị SI
                  </label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full rounded-lg border-2 border-[#18181B] bg-white px-2.5 py-1.5 font-mono text-xs text-[#18181B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-black text-[#18181B]">
                    Chuỗi chấp nhận (cách nhau dấu phẩy)
                  </label>
                  <input
                    type="text"
                    value={acceptedTextsStr}
                    onChange={(e) => setAcceptedTextsStr(e.target.value)}
                    className="w-full rounded-lg border-2 border-[#18181B] bg-white px-2.5 py-1.5 font-mono text-xs text-[#18181B]"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <span className="block text-xs font-black text-[#18181B]">
                  4 Phương án &amp; Chẩn đoán bẫy (tick chọn đáp án đúng)
                </span>
                {options.map((opt, idx) => {
                  const isCorrect = correctOptionIds.includes(opt.id);
                  return (
                    <div
                      key={opt.id}
                      className={`rounded-2xl border-2 border-[#18181B] p-3 ${
                        isCorrect ? 'bg-[#ECFDF5]' : 'bg-[#FFFDF7]'
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="font-mono text-xs font-black text-[#18181B]">
                          Phương án {opt.id}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleCorrectId(opt.id)}
                          className={`inline-flex items-center gap-1 rounded-lg border border-[#18181B] px-2 py-0.5 text-[11px] font-black ${
                            isCorrect
                              ? 'bg-[#10B981] text-[#18181B]'
                              : 'bg-white text-[#52525B]'
                          }`}
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          {isCorrect ? 'Đáp án đúng' : 'Đặt làm đúng'}
                        </button>
                      </div>
                      <input
                        type="text"
                        value={opt.contentLatex}
                        onChange={(e) =>
                          updateOptionField(idx, 'contentLatex', e.target.value)
                        }
                        placeholder="Nội dung phương án..."
                        className="mb-1.5 w-full rounded-lg border-2 border-[#18181B] bg-white px-2.5 py-1.5 font-mono text-xs text-[#18181B]"
                      />
                      <input
                        type="text"
                        value={opt.trapDiagnosis}
                        onChange={(e) =>
                          updateOptionField(idx, 'trapDiagnosis', e.target.value)
                        }
                        placeholder="Giải thích bẫy khi chọn nhầm..."
                        className="w-full rounded-lg border-2 border-[#18181B] bg-white px-2.5 py-1.5 text-xs text-[#18181B]"
                      />
                    </div>
                  );
                })}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-black text-[#18181B]">
                Lời giải bản chất từng bước (KaTeX)
              </label>
              <textarea
                rows={4}
                value={stepByStepSolutionLatex}
                onChange={(e) => setStepByStepSolutionLatex(e.target.value)}
                className="w-full rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] p-3 font-mono text-xs text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border-2 border-[#18181B] bg-white px-4 py-2 text-xs font-black text-[#18181B] hover:bg-[#F4F4F5]"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                data-testid="save-inline-editor-btn"
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#10B981] px-5 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm transition active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Đang lưu...' : 'Lưu vào IndexedDB'}
              </button>
            </div>
          </div>

          {/* Right Pane: Live KaTeX Preview */}
          <div className="space-y-4 overflow-y-auto bg-[#FFFDF7] p-5">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#2563EB]">
              <Eye className="h-4 w-4" />
              Live KaTeX Preview (Thời gian thực)
            </div>

            <div
              data-testid="inline-editor-preview"
              className="rounded-2xl border-2 border-[#18181B] bg-white p-4 text-sm shadow-tactile-sm"
            >
              <AcademicMarkdown content={stemLatex} />
            </div>

            {type !== 'short_answer' ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {options.map((opt) => {
                  const isCorrect = correctOptionIds.includes(opt.id);
                  return (
                    <div
                      key={opt.id}
                      className={`rounded-2xl border-2 border-[#18181B] p-3 text-xs ${
                        isCorrect ? 'bg-[#D1FAE5]' : 'bg-white'
                      }`}
                    >
                      <div className="mb-1 font-mono font-black text-[#18181B]">
                        {opt.id} {isCorrect ? '(Đúng)' : ''}
                      </div>
                      <AcademicMarkdown
                        content={opt.contentLatex}
                        showWarningBadge={false}
                      />
                    </div>
                  );
                })}
              </div>
            ) : null}

            <div className="rounded-2xl border-2 border-[#18181B] bg-white p-4 text-xs shadow-tactile-sm">
              <div className="mb-1.5 font-black text-[#2563EB]">
                Xem trước lời giải từng bước:
              </div>
              <AcademicMarkdown content={stepByStepSolutionLatex} />
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

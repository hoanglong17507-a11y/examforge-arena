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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Trình sửa câu hỏi trực tiếp với Live KaTeX Preview"
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-arena-border bg-arena-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-arena-border px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-arena-electric/20 text-arena-electric">
              <Pencil className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-white sm:text-base">
                Inline Live Studio — Sửa Trực Tiếp &amp; Xem Trước KaTeX
              </h2>
              <p className="font-mono text-[11px] text-slate-400">
                ID: {question.id} · Lưu trực tiếp vào IndexedDB
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng trình sửa"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-arena-elevated hover:text-white"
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
          <div className="space-y-4 overflow-y-auto border-b border-arena-border p-5 lg:border-b-0 lg:border-r">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Độ khó
                </label>
                <select
                  value={difficulty}
                  onChange={(e) =>
                    setDifficulty(Number(e.target.value) as DifficultyTier)
                  }
                  className="w-full rounded-xl border border-arena-border bg-arena-canvas px-3 py-2 text-xs text-white"
                >
                  <option value={1}>Mức 1 · Bản chất</option>
                  <option value={2}>Mức 2 · Giải nhanh</option>
                  <option value={3}>Mức 3 · Bẫy cuối kì</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Nhãn phân loại bẫy
                </label>
                <input
                  type="text"
                  value={trapCategory}
                  onChange={(e) => setTrapCategory(e.target.value)}
                  className="w-full rounded-xl border border-arena-border bg-arena-canvas px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="inline-editor-stem"
                className="mb-1 block text-xs font-semibold text-slate-300"
              >
                Đề bài (Markdown + KaTeX)
              </label>
              <textarea
                id="inline-editor-stem"
                rows={4}
                value={stemLatex}
                onChange={(e) => setStemLatex(e.target.value)}
                className="w-full rounded-xl border border-arena-border bg-arena-canvas p-3 font-mono text-xs text-white focus:border-arena-electric focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Gợi ý bản chất (Intuition Hint)
              </label>
              <textarea
                rows={2}
                value={intuitionHintLatex}
                onChange={(e) => setIntuitionHintLatex(e.target.value)}
                className="w-full rounded-xl border border-arena-border bg-arena-canvas p-2.5 font-mono text-xs text-white focus:border-arena-electric focus:outline-none"
              />
            </div>

            {type === 'short_answer' ? (
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-arena-border bg-arena-canvas/60 p-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    Giá trị số chuẩn
                  </label>
                  <input
                    type="text"
                    value={numericValueStr}
                    onChange={(e) => setNumericValueStr(e.target.value)}
                    className="w-full rounded-lg border border-arena-border bg-arena-surface px-2.5 py-1.5 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    Dung sai (±)
                  </label>
                  <input
                    type="text"
                    value={toleranceStr}
                    onChange={(e) => setToleranceStr(e.target.value)}
                    className="w-full rounded-lg border border-arena-border bg-arena-surface px-2.5 py-1.5 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    Đơn vị SI
                  </label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full rounded-lg border border-arena-border bg-arena-surface px-2.5 py-1.5 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    Chuỗi chấp nhận (cách nhau dấu phẩy)
                  </label>
                  <input
                    type="text"
                    value={acceptedTextsStr}
                    onChange={(e) => setAcceptedTextsStr(e.target.value)}
                    className="w-full rounded-lg border border-arena-border bg-arena-surface px-2.5 py-1.5 font-mono text-xs text-white"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <span className="block text-xs font-semibold text-slate-300">
                  4 Phương án &amp; Chẩn đoán bẫy (tick chọn đáp án đúng)
                </span>
                {options.map((opt, idx) => {
                  const isCorrect = correctOptionIds.includes(opt.id);
                  return (
                    <div
                      key={opt.id}
                      className={`rounded-xl border p-3 ${
                        isCorrect
                          ? 'border-emerald-500/50 bg-emerald-500/10'
                          : 'border-arena-border bg-arena-canvas/60'
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-white">
                          Phương án {opt.id}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleCorrectId(opt.id)}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                            isCorrect
                              ? 'bg-emerald-500 text-arena-canvas'
                              : 'bg-arena-elevated text-slate-300'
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
                        className="mb-1.5 w-full rounded-lg border border-arena-border bg-arena-surface px-2.5 py-1.5 font-mono text-xs text-white"
                      />
                      <input
                        type="text"
                        value={opt.trapDiagnosis}
                        onChange={(e) =>
                          updateOptionField(idx, 'trapDiagnosis', e.target.value)
                        }
                        placeholder="Giải thích bẫy khi chọn nhầm..."
                        className="w-full rounded-lg border border-arena-border bg-arena-surface px-2.5 py-1.5 text-xs text-slate-200"
                      />
                    </div>
                  );
                })}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Lời giải bản chất từng bước (KaTeX)
              </label>
              <textarea
                rows={4}
                value={stepByStepSolutionLatex}
                onChange={(e) => setStepByStepSolutionLatex(e.target.value)}
                className="w-full rounded-xl border border-arena-border bg-arena-canvas p-3 font-mono text-xs text-white focus:border-arena-electric focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-arena-border bg-arena-elevated px-4 py-2 text-xs font-bold text-slate-200"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                data-testid="save-inline-editor-btn"
                className="inline-flex items-center gap-1.5 rounded-xl border-b-4 border-arena-emeraldDark bg-arena-emerald px-5 py-2 text-xs font-extrabold text-arena-canvas transition active:translate-y-0.5 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Đang lưu...' : 'Lưu vào IndexedDB'}
              </button>
            </div>
          </div>

          {/* Right Pane: Live KaTeX Preview */}
          <div className="space-y-4 overflow-y-auto bg-arena-canvas/55 p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300">
              <Eye className="h-4 w-4" />
              Live KaTeX Preview (Thời gian thực)
            </div>

            <div
              data-testid="inline-editor-preview"
              className="rounded-xl border border-arena-border bg-arena-surface p-4 text-sm"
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
                      className={`rounded-xl border p-3 text-xs ${
                        isCorrect
                          ? 'border-emerald-500/50 bg-emerald-500/10'
                          : 'border-arena-border bg-arena-surface'
                      }`}
                    >
                      <div className="mb-1 font-mono font-bold text-slate-200">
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

            <div className="rounded-xl border border-sky-500/30 bg-sky-950/20 p-4 text-xs">
              <div className="mb-1.5 font-bold text-sky-300">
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

'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Flame,
  HelpCircle,
  MessageSquare,
  Pencil,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { AcademicMarkdown } from '@/components/academic/AcademicMarkdown';
import {
  CHAPTERS_SAMPLE,
  EXAM_META,
  PreviewView,
  SAMPLE_QUESTION,
  SampleOption,
} from './sampleData';

interface ProposalProps {
  view: PreviewView;
  onChangeView: (view: PreviewView) => void;
}

const SERIF = { fontFamily: "'Cambria', 'Times New Roman', ui-serif, serif" };

export function Proposal1Editorial({ view, onChangeView }: ProposalProps) {
  const [selectedId, setSelectedId] = useState<'A' | 'B' | 'C' | 'D' | null>(null);
  const [showHint, setShowHint] = useState(false);

  const selectedOption: SampleOption | undefined = SAMPLE_QUESTION.options.find(
    (o) => o.id === selectedId
  );
  const isWrong = selectedId !== null && selectedId !== SAMPLE_QUESTION.correctId;
  const isCorrect = selectedId === SAMPLE_QUESTION.correctId;

  return (
    <div className="min-h-screen bg-[#F8F6F1] pb-24 text-[#18181B]">
      {/* Top Editorial Masthead */}
      <header className="border-b border-[#E4DFD3] bg-[#F8F6F1]/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
          <div className="flex items-baseline gap-3">
            <span style={SERIF} className="text-xl font-bold tracking-tight text-[#18181B]">
              ExamForge
            </span>
            <span className="hidden text-xs uppercase tracking-[0.18em] text-[#71717A] sm:inline">
              Tập Ôn Thi Đại Học
            </span>
          </div>

          <nav className="hidden items-center gap-6 text-sm font-medium text-[#52525B] md:flex">
            <button
              type="button"
              onClick={() => onChangeView('dashboard')}
              className={`border-b-2 pb-1 transition-colors ${
                view === 'dashboard'
                  ? 'border-[#C2410C] font-semibold text-[#18181B]'
                  : 'border-transparent hover:text-[#18181B]'
              }`}
            >
              Tổng quan môn học
            </button>
            <span className="cursor-default pb-1 hover:text-[#18181B]">Thư viện PDF</span>
            <button
              type="button"
              onClick={() => onChangeView('arena')}
              className={`border-b-2 pb-1 transition-colors ${
                view === 'arena'
                  ? 'border-[#C2410C] font-semibold text-[#18181B]'
                  : 'border-transparent hover:text-[#18181B]'
              }`}
            >
              Phòng luyện đề
            </button>
            <span className="cursor-default pb-1 hover:text-[#18181B]">Kho lỗi sai (4)</span>
          </nav>

          <div className="flex items-center gap-3 text-xs font-medium text-[#52525B]">
            <span className="hidden items-center gap-1.5 rounded-md border border-[#E4DFD3] bg-white px-2.5 py-1 sm:inline-flex">
              <Clock className="h-3.5 w-3.5 text-[#C2410C]" />
              25:00
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E4DFD3] bg-white px-2.5 py-1 text-[#18181B]">
              <Volume2 className="h-3.5 w-3.5 text-[#15803D]" />
              Âm nền
            </span>
          </div>
        </div>
      </header>

      {view === 'dashboard' ? (
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
          {/* Editorial Title Band — No Box-in-Box, No Glow */}
          <div className="flex flex-col justify-between gap-6 border-b border-[#E4DFD3] pb-8 lg:flex-row lg:items-end">
            <div className="max-w-2xl space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C2410C]">
                Kì thi cuối kì · Còn {EXAM_META.daysUntilExam} ngày ({EXAM_META.examDateLabel})
              </p>
              <h1 style={SERIF} className="text-3xl font-bold tracking-tight text-[#18181B] sm:text-4xl">
                {EXAM_META.courseName}
              </h1>
              <p className="text-sm leading-relaxed text-[#52525B] sm:text-base">
                Lộ trình ôn tập tập trung vào các chương có mật độ sai số cao và câu hỏi bẫy dấu. Dữ liệu trích trực tiếp từ {EXAM_META.documentName}.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onChangeView('arena')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#18181B] px-5 py-3 text-sm font-semibold text-[#F8F6F1] transition hover:bg-[#27272A]"
              >
                Luyện chương yếu nhất
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onChangeView('arena')}
                className="inline-flex items-center gap-2 rounded-lg border border-[#D4CFC3] bg-white px-4 py-3 text-sm font-medium text-[#18181B] transition hover:border-[#18181B]"
              >
                In tờ tóm tắt A4
              </button>
            </div>
          </div>

          {/* Asymmetric 8 / 4 Academic Ledger */}
          <div className="mt-8 grid gap-8 lg:grid-cols-12">
            {/* Left 8 Cols: Syllabus Mastery Ledger */}
            <section className="lg:col-span-8">
              <div className="mb-4 flex items-center justify-between">
                <h2 style={SERIF} className="text-xl font-bold text-[#18181B]">
                  Mục lục mức độ nắm vững
                </h2>
                <span className="text-xs text-[#71717A]">
                  {EXAM_META.totalQuestions} câu hỏi đã bóc tách
                </span>
              </div>

              <div className="divide-y divide-[#E4DFD3] rounded-xl border border-[#E4DFD3] bg-white">
                {CHAPTERS_SAMPLE.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex flex-col justify-between gap-4 p-5 transition hover:bg-[#FCFAF6] sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-[#71717A]">{ch.code}</span>
                        <span
                          className={`font-medium ${
                            ch.status === 'weak'
                              ? 'text-[#C2410C]'
                              : ch.status === 'medium'
                                ? 'text-[#B45309]'
                                : 'text-[#15803D]'
                          }`}
                        >
                          · {ch.focusTag}
                        </span>
                        <span className="text-[#A1A1AA]">· {ch.questionCount} câu · {ch.avgSeconds}s/câu</span>
                      </div>
                      <h3 className="text-base font-semibold text-[#18181B]">{ch.title}</h3>
                    </div>

                    <div className="flex items-center justify-between gap-5 sm:justify-end">
                      <div className="w-32 space-y-1">
                        <div className="flex justify-between text-xs font-medium">
                          <span className="text-[#71717A]">Độ vững</span>
                          <span className="font-mono font-bold text-[#18181B]">{ch.masteryPct}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFECE3]">
                          <div
                            className={`h-full rounded-full ${
                              ch.status === 'weak'
                                ? 'bg-[#C2410C]'
                                : ch.status === 'medium'
                                  ? 'bg-[#D97706]'
                                  : 'bg-[#15803D]'
                            }`}
                            style={{ width: `${ch.masteryPct}%` }}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onChangeView('arena')}
                        className="shrink-0 text-sm font-semibold text-[#C2410C] underline-offset-4 hover:underline"
                      >
                        Luyện tập
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Right 4 Cols: Margin Notes / Readiness / Blindspots */}
            <aside className="space-y-5 lg:col-span-4">
              <div className="rounded-xl border border-[#E4DFD3] bg-white p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#71717A]">
                  Chỉ số sẵn sàng thi
                </p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span style={SERIF} className="text-5xl font-bold text-[#18181B]">
                    {EXAM_META.readinessPct}%
                  </span>
                  <span className="text-xs font-medium text-[#15803D]">+8% tuần này</span>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-[#52525B]">
                  Mục tiêu an toàn qua môn &amp; đạt A là <strong>85%</strong>. Chỉ cần kéo Chương 2 lên 70% bạn sẽ vượt ngưỡng an toàn.
                </p>
                <div className="mt-4 grid grid-cols-2 divide-x divide-[#E4DFD3] border-t border-[#E4DFD3] pt-3 text-center">
                  <div>
                    <div className="font-mono text-lg font-bold text-[#18181B]">
                      {EXAM_META.streakDays} ngày
                    </div>
                    <div className="text-[11px] text-[#71717A]">Chuỗi liên tiếp</div>
                  </div>
                  <div>
                    <div className="font-mono text-lg font-bold text-[#C2410C]">
                      {EXAM_META.activeMistakes} câu
                    </div>
                    <div className="text-[11px] text-[#71717A]">Cần xóa điểm mù</div>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border-l-4 border-[#C2410C] border-y border-r border-y-[#E4DFD3] border-r-[#E4DFD3] bg-[#FFFDF9] p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#C2410C]">
                  Ghi chú bẫy hay gặp
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[#27272A]">
                  Bạn thường mất điểm ở <strong>quy ước dấu trừ định luật Lenz</strong> và quên nhân hệ số số vòng dây <span style={SERIF} className="italic font-semibold">N</span>.
                </p>
                <button
                  type="button"
                  onClick={() => onChangeView('arena')}
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#18181B] underline underline-offset-4"
                >
                  Làm ngay 4 câu gỡ lỗi <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </aside>
          </div>
        </main>
      ) : (
        /* Arena View — Paper Exam Sheet + Editorial Left-Rule Diagnostic */
        <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
          {/* Quiet Paper Progress Strip */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 text-xs text-[#52525B]">
            <div className="flex items-center gap-3">
              <span className="font-mono font-bold text-[#18181B]">
                CÂU {SAMPLE_QUESTION.index} / {SAMPLE_QUESTION.total}
              </span>
              <span>·</span>
              <span>{SAMPLE_QUESTION.chapterTitle}</span>
              <span className="hidden items-center gap-1 font-medium text-[#C2410C] sm:inline-flex">
                <Flame className="h-3.5 w-3.5" /> Chuỗi {SAMPLE_QUESTION.combo}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono font-semibold text-[#18181B]">
                00:{SAMPLE_QUESTION.timeLeftSec}
              </span>
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded border border-[#E4DFD3] bg-white px-2.5 py-1 font-medium text-[#18181B] hover:border-[#18181B]"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#C2410C]" />
                Tr.{SAMPLE_QUESTION.sourcePage}
              </button>
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded border border-[#E4DFD3] bg-white px-2.5 py-1 font-medium text-[#18181B] hover:border-[#18181B]"
              >
                <Pencil className="h-3.5 w-3.5" />
                Sửa (E)
              </button>
            </div>
          </div>

          {/* Hairline progress */}
          <div className="mb-8 h-1 w-full bg-[#E4DFD3]">
            <div className="h-full bg-[#18181B]" style={{ width: '40%' }} />
          </div>

          {/* Question Paper Sheet */}
          <article className="rounded-xl border border-[#E4DFD3] bg-white p-6 shadow-sm sm:p-8">
            <div className="mb-4 flex items-center justify-between text-xs text-[#71717A]">
              <span>{SAMPLE_QUESTION.sourceSection}</span>
              <span className="font-medium text-[#C2410C]">{SAMPLE_QUESTION.difficultyLabel}</span>
            </div>

            <div className="text-[16px] leading-relaxed text-[#18181B]">
              <AcademicMarkdown tone="light" content={SAMPLE_QUESTION.stemMarkdown} />
            </div>

            {showHint && (
              <div className="mt-4 rounded-lg border border-[#E4DFD3] bg-[#FAF8F3] p-3.5 text-sm text-[#3F3F46]">
                <AcademicMarkdown tone="light" content={`**Gợi ý bản chất:** ${SAMPLE_QUESTION.hint}`} />
              </div>
            )}

            {/* Clean Typographic Options */}
            <div className="mt-6 space-y-2.5">
              {SAMPLE_QUESTION.options.map((opt) => {
                const chosen = selectedId === opt.id;
                const isAnswer = opt.id === SAMPLE_QUESTION.correctId;
                let borderStyle = 'border-[#E4DFD3] bg-white hover:border-[#18181B]';
                let stampStyle = 'border-[#D4CFC3] text-[#52525B] bg-[#F8F6F1]';

                if (selectedId) {
                  if (isAnswer) {
                    borderStyle = 'border-[#15803D] bg-[#F2FBF5]';
                    stampStyle = 'border-[#15803D] bg-[#15803D] text-white';
                  } else if (chosen) {
                    borderStyle = 'border-[#C2410C] bg-[#FFF5F2]';
                    stampStyle = 'border-[#C2410C] bg-[#C2410C] text-white';
                  } else {
                    borderStyle = 'border-[#EFECE3] bg-white opacity-60';
                  }
                }

                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedId(opt.id)}
                    className={`flex w-full items-center gap-3.5 rounded-lg border px-4 py-3.5 text-left transition ${borderStyle}`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded border font-mono text-xs font-bold ${stampStyle}`}
                    >
                      {opt.id}
                    </span>
                    <div className="min-w-0 flex-1">
                      <AcademicMarkdown tone="light" content={opt.latex} showWarningBadge={false} />
                    </div>
                    {selectedId && isAnswer && (
                      <Check className="h-4 w-4 shrink-0 text-[#15803D]" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Subtle Utility Strip */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFECE3] pt-4 text-xs text-[#52525B]">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowHint((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded border border-[#E4DFD3] px-2.5 py-1.5 font-medium hover:border-[#18181B] hover:text-[#18181B]"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  Gợi ý (H)
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedId('A')}
                  className="rounded border border-[#E4DFD3] px-2.5 py-1.5 font-medium hover:border-[#18181B]"
                >
                  Thử chọn bẫy A
                </button>
                {selectedId && (
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="inline-flex items-center gap-1 rounded border border-[#E4DFD3] px-2.5 py-1.5 font-medium hover:border-[#18181B]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Làm lại
                  </button>
                )}
              </div>
              <span className="font-mono text-[11px] text-[#71717A]">
                Phím tắt: 1–4 chọn · H gợi ý · E sửa đề
              </span>
            </div>
          </article>

          {/* Editorial 2-Way Diagnostic Sheet */}
          {selectedId && (
            <section
              className={`mt-5 rounded-xl border bg-white p-6 ${
                isWrong ? 'border-l-4 border-[#C2410C] border-y-[#E4DFD3] border-r-[#E4DFD3]' : 'border-l-4 border-[#15803D] border-y-[#E4DFD3] border-r-[#E4DFD3]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 style={SERIF} className="text-lg font-bold text-[#18181B]">
                  {isWrong ? 'Chẩn đoán lỗi tư duy' : 'Chính xác — Đã nắm bản chất'}
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#18181B] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Phục thù câu tương tự
                </button>
              </div>

              {isWrong && selectedOption?.trapDiagnosis && (
                <div className="mt-3 rounded-lg bg-[#FFF5F2] p-3.5 text-sm text-[#7C2D12]">
                  <AcademicMarkdown tone="light" content={selectedOption.trapDiagnosis} />
                </div>
              )}

              {isCorrect && (
                <p className="mt-2 text-sm text-[#166534]">
                  Bạn đã giữ đúng quy ước dấu âm của định luật Lenz và nhân đủ $N = 120$ vòng.
                </p>
              )}

              <div className="mt-4 border-t border-[#EFECE3] pt-4 text-sm">
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#71717A]">
                  Lời giải chuẩn hóa từng bước
                </p>
                <AcademicMarkdown tone="light" content={SAMPLE_QUESTION.explanationMarkdown} />
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#EFECE3] pt-3">
                <MessageSquare className="h-4 w-4 text-[#71717A]" />
                {SAMPLE_QUESTION.socraticQuickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="rounded-full border border-[#E4DFD3] bg-[#FAF8F3] px-3 py-1 text-xs font-medium text-[#27272A] hover:border-[#18181B]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </section>
          )}
        </main>
      )}
    </div>
  );
}

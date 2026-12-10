'use client';

import React, { useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Check,
  Cloud,
  Flame,
  HelpCircle,
  LayoutDashboard,
  Pencil,
  RotateCcw,
  ShieldAlert,
  Skull,
  Sparkles,
  Swords,
  Timer,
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

export function Proposal3Obsidian({ view, onChangeView }: ProposalProps) {
  const [selectedId, setSelectedId] = useState<'A' | 'B' | 'C' | 'D' | null>(null);
  const [showHint, setShowHint] = useState(false);

  const selectedOption: SampleOption | undefined = SAMPLE_QUESTION.options.find(
    (o) => o.id === selectedId
  );
  const isWrong = selectedId !== null && selectedId !== SAMPLE_QUESTION.correctId;

  return (
    <div className="min-h-screen bg-[#0B0C0F] pb-24 text-[#F4F4F5] md:flex md:pb-0">
      {/* Persistent Left Sidebar (Linear / Raycast style) */}
      <aside className="hidden w-[228px] shrink-0 flex-col justify-between border-r border-white/[0.08] bg-[#0E1015] p-4 md:flex">
        <div className="space-y-6">
          <div className="flex items-center justify-between px-2">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#3B82F6]" />
              <span className="text-sm font-semibold tracking-tight text-white">
                ExamForge
              </span>
            </div>
            <span className="rounded border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
              PRO
            </span>
          </div>

          <nav className="space-y-1 text-[13px] font-medium">
            <button
              type="button"
              onClick={() => onChangeView('dashboard')}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 transition ${
                view === 'dashboard'
                  ? 'bg-white/[0.08] text-white'
                  : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
              }`}
            >
              <LayoutDashboard className="h-4 w-4 text-zinc-400" />
              Tổng quan
            </button>
            <div className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-zinc-400">
              <BookOpen className="h-4 w-4" />
              Tài liệu nguồn
            </div>
            <button
              type="button"
              onClick={() => onChangeView('arena')}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 transition ${
                view === 'arena'
                  ? 'bg-white/[0.08] text-white'
                  : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
              }`}
            >
              <Swords className="h-4 w-4 text-[#3B82F6]" />
              Đấu trường tập trung
            </button>
            <div className="flex items-center justify-between rounded-lg px-2.5 py-2 text-zinc-400">
              <span className="flex items-center gap-2.5">
                <ShieldAlert className="h-4 w-4" />
                Điểm mù
              </span>
              <span className="font-mono text-xs text-zinc-500">{EXAM_META.activeMistakes}</span>
            </div>
            <div className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-zinc-400">
              <Skull className="h-4 w-4" />
              Đấu trùm
            </div>
          </nav>
        </div>

        {/* Bottom Quiet Tools */}
        <div className="space-y-2 border-t border-white/[0.08] pt-4 text-xs text-zinc-400">
          <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#14171F] px-3 py-2">
            <span className="inline-flex items-center gap-1.5">
              <Timer className="h-3.5 w-3.5 text-[#3B82F6]" />
              Pomodoro
            </span>
            <span className="font-mono text-zinc-200">25:00</span>
          </div>
          <div className="flex items-center justify-between px-2 py-1 text-[11px] text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
              <Cloud className="h-3.5 w-3.5 text-emerald-500" />
              Đã đồng bộ
            </span>
            <Volume2 className="h-3.5 w-3.5 text-zinc-400" />
          </div>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="min-w-0 flex-1">
        {/* Ultra-Thin 48px Focus Header */}
        <header className="flex h-12 items-center justify-between border-b border-white/[0.08] px-4 sm:px-8">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <span className="font-medium text-zinc-200">Vật Lý 2</span>
            <span>/</span>
            <span>{view === 'dashboard' ? 'Tổng quan tiến độ' : 'Phiên luyện tốc độ'}</span>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <div className="flex items-center gap-1 md:hidden">
              <button
                type="button"
                onClick={() => onChangeView('dashboard')}
                className={`rounded px-2 py-1 ${
                  view === 'dashboard' ? 'bg-white/10 text-white' : 'text-zinc-400'
                }`}
              >
                Tổng quan
              </button>
              <button
                type="button"
                onClick={() => onChangeView('arena')}
                className={`rounded px-2 py-1 ${
                  view === 'arena' ? 'bg-[#3B82F6]/20 text-blue-300' : 'text-zinc-400'
                }`}
              >
                Đấu trường
              </button>
            </div>
            <span className="hidden font-mono text-zinc-400 sm:inline">
              Thi sau {EXAM_META.daysUntilExam}d
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 font-mono text-zinc-200">
              <Flame className="h-3 w-3 text-amber-400" />
              {EXAM_META.streakDays}d
            </span>
          </div>
        </header>

        {view === 'dashboard' ? (
          <main className="mx-auto max-w-4xl space-y-8 px-4 py-8 sm:px-8">
            {/* Typographic Readiness Header — NO Neon Glow, NO Gradient Cards */}
            <section className="flex flex-col justify-between gap-6 border-b border-white/[0.08] pb-7 sm:flex-row sm:items-end">
              <div className="space-y-1.5">
                <p className="font-mono text-xs uppercase tracking-wider text-[#3B82F6]">
                  Mục tiêu cuối kì · {EXAM_META.examDateLabel}
                </p>
                <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  Mức sẵn sàng đạt {EXAM_META.readinessPct}%
                </h1>
                <p className="text-sm text-zinc-400">
                  {EXAM_META.totalQuestions} câu hỏi hoạt động · {EXAM_META.activeMistakes} câu sai cần xử lý hôm nay.
                </p>
              </div>

              <button
                type="button"
                onClick={() => onChangeView('arena')}
                className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-500"
              >
                Luyện chương yếu (Ch.2)
                <ArrowUpRight className="h-4 w-4" />
              </button>
            </section>

            {/* Hairline 3-Stat Row */}
            <section className="grid grid-cols-3 divide-x divide-white/[0.08] rounded-xl border border-white/[0.08] bg-[#111319]">
              <div className="p-4 sm:p-5">
                <p className="text-xs text-zinc-500">Đếm ngược</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-white">
                  {EXAM_META.daysUntilExam} ngày
                </p>
              </div>
              <div className="p-4 sm:p-5">
                <p className="text-xs text-zinc-500">Điểm mù mở</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-rose-400">
                  {EXAM_META.activeMistakes} câu
                </p>
              </div>
              <div className="p-4 sm:p-5">
                <p className="text-xs text-zinc-500">Phản xạ TB</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-emerald-400">28s</p>
              </div>
            </section>

            {/* Clean Hairline Chapter Table */}
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-medium text-zinc-300">Phân rã theo chương</h2>
                <span className="font-mono text-xs text-zinc-500">Sắp xếp theo rủi ro</span>
              </div>

              <div className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.08] bg-[#111319]">
                {CHAPTERS_SAMPLE.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex flex-col justify-between gap-3 px-4 py-3.5 transition hover:bg-white/[0.02] sm:flex-row sm:items-center sm:px-5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          ch.status === 'weak'
                            ? 'bg-rose-500'
                            : ch.status === 'medium'
                              ? 'bg-amber-400'
                              : 'bg-emerald-500'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-zinc-100">
                          {ch.title}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 font-mono text-[11px] text-zinc-500">
                          <span>{ch.code}</span>
                          <span>·</span>
                          <span>{ch.focusTag}</span>
                          <span>·</span>
                          <span>{ch.avgSeconds}s/câu</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-4 sm:justify-end">
                      <div className="flex items-center gap-2.5">
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/[0.08]">
                          <div
                            className={`h-full rounded-full ${
                              ch.status === 'weak'
                                ? 'bg-rose-500'
                                : ch.status === 'medium'
                                  ? 'bg-amber-400'
                                  : 'bg-emerald-500'
                            }`}
                            style={{ width: `${ch.masteryPct}%` }}
                          />
                        </div>
                        <span className="w-9 text-right font-mono text-xs text-zinc-300">
                          {ch.masteryPct}%
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onChangeView('arena')}
                        className="rounded-md border border-white/[0.1] px-2.5 py-1 text-xs font-medium text-zinc-300 transition hover:border-white/25 hover:text-white"
                      >
                        Luyện
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </main>
        ) : (
          /* Arena View — Obsidian Quiet Focus Canvas */
          <main className="mx-auto max-w-3xl px-4 py-7 sm:px-8 sm:py-10">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
              <div className="flex items-center gap-2.5 font-mono">
                <span className="text-zinc-200">
                  {String(SAMPLE_QUESTION.index).padStart(2, '0')}/{SAMPLE_QUESTION.total}
                </span>
                <span className="text-zinc-600">|</span>
                <span className="text-[#3B82F6]">COMBO ×{SAMPLE_QUESTION.combo}</span>
                <span className="text-zinc-600">|</span>
                <span>00:{SAMPLE_QUESTION.timeLeftSec}</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] bg-[#14171F] px-2.5 py-1 text-zinc-300 hover:border-white/25"
                >
                  <BookOpen className="h-3.5 w-3.5 text-[#3B82F6]" />
                  Tr.{SAMPLE_QUESTION.sourcePage}
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] bg-[#14171F] px-2.5 py-1 text-zinc-300 hover:border-white/25"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  E
                </button>
              </div>
            </div>

            <section className="rounded-xl border border-white/[0.08] bg-[#12141B] p-6 sm:p-7">
              <div className="mb-3 font-mono text-[11px] uppercase tracking-wider text-zinc-500">
                {SAMPLE_QUESTION.sourceSection} · {SAMPLE_QUESTION.difficultyLabel}
              </div>

              <AcademicMarkdown tone="dark" content={SAMPLE_QUESTION.stemMarkdown} />

              {showHint && (
                <div className="mt-4 rounded-lg border border-blue-500/25 bg-blue-500/10 p-3.5 text-sm">
                  <AcademicMarkdown tone="dark" content={`**Gợi ý:** ${SAMPLE_QUESTION.hint}`} />
                </div>
              )}

              {/* Keyboard-first Crisp Rows */}
              <div className="mt-6 space-y-2.5">
                {SAMPLE_QUESTION.options.map((opt, idx) => {
                  const chosen = selectedId === opt.id;
                  const isAnswer = opt.id === SAMPLE_QUESTION.correctId;

                  let rowClass =
                    'border-white/[0.08] bg-[#171A23] hover:border-white/25 hover:bg-[#1C202B]';
                  if (selectedId) {
                    if (isAnswer) {
                      rowClass = 'border-emerald-500/70 bg-emerald-500/10';
                    } else if (chosen) {
                      rowClass = 'border-rose-500/70 bg-rose-500/10';
                    } else {
                      rowClass = 'border-white/[0.04] bg-[#12141B] opacity-45';
                    }
                  }

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedId(opt.id)}
                      className={`flex w-full items-center gap-3.5 rounded-lg border px-4 py-3.5 text-left transition ${rowClass}`}
                    >
                      <kbd className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-white/15 bg-[#0B0C0F] font-mono text-[11px] text-zinc-300">
                        {idx + 1}
                      </kbd>
                      <div className="min-w-0 flex-1">
                        <AcademicMarkdown tone="dark" content={opt.latex} showWarningBadge={false} />
                      </div>
                      {selectedId && isAnswer && (
                        <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-4 text-xs text-zinc-400">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowHint((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 px-2.5 py-1 hover:text-white"
                  >
                    <HelpCircle className="h-3.5 w-3.5 text-[#3B82F6]" />
                    Gợi ý (H)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedId('A')}
                    className="rounded-md border border-white/10 px-2.5 py-1 hover:text-white"
                  >
                    Thử bẫy A
                  </button>
                  {selectedId && (
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      className="inline-flex items-center gap-1 rounded-md border border-white/10 px-2.5 py-1 hover:text-white"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Đặt lại
                    </button>
                  )}
                </div>
                <span className="font-mono text-[11px] text-zinc-500">Enter để qua câu</span>
              </div>
            </section>

            {selectedId && (
              <section className="mt-4 rounded-xl border border-white/[0.1] bg-[#12141B] p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`font-mono text-xs font-semibold uppercase ${
                      isWrong ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {isWrong ? 'Chẩn đoán sai số' : 'Xác minh chính xác'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#3B82F6] px-3 py-1.5 text-xs font-medium text-white"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Sinh biến thể phục thù
                  </button>
                </div>

                {isWrong && selectedOption?.trapDiagnosis && (
                  <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3.5 text-sm">
                    <AcademicMarkdown tone="dark" content={selectedOption.trapDiagnosis} />
                  </div>
                )}

                <div className="mt-4 border-t border-white/[0.06] pt-4 text-sm">
                  <AcademicMarkdown tone="dark" content={SAMPLE_QUESTION.explanationMarkdown} />
                </div>
              </section>
            )}
          </main>
        )}
      </div>
    </div>
  );
}

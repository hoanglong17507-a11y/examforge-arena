'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  HelpCircle,
  Pencil,
  RotateCcw,
  Sparkles,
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

export function Proposal5SwissLab({ view, onChangeView }: ProposalProps) {
  const [selectedId, setSelectedId] = useState<'A' | 'B' | 'C' | 'D' | null>(null);
  const [showHint, setShowHint] = useState(false);

  const selectedOption: SampleOption | undefined = SAMPLE_QUESTION.options.find(
    (o) => o.id === selectedId
  );
  const isWrong = selectedId !== null && selectedId !== SAMPLE_QUESTION.correctId;

  return (
    <div className="min-h-screen bg-[#F0F1F4] pb-24 text-[#111111]">
      {/* Exposed Swiss Grid Top Header */}
      <header className="border-b border-[#111111] bg-white">
        <div className="mx-auto grid max-w-6xl grid-cols-2 items-center md:grid-cols-12">
          <div className="flex items-center gap-3 px-4 py-3.5 md:col-span-4 md:border-r md:border-[#111111]">
            <span className="inline-block h-3 w-3 bg-[#FF4F00]" />
            <span className="font-mono text-xs font-bold uppercase tracking-[0.16em]">
              EXAMFORGE // LAB
            </span>
          </div>

          <div className="hidden items-center gap-6 px-6 py-3.5 font-mono text-xs uppercase tracking-wider md:col-span-5 md:flex md:border-r md:border-[#111111]">
            <button
              type="button"
              onClick={() => onChangeView('dashboard')}
              className={
                view === 'dashboard'
                  ? 'font-bold text-[#FF4F00]'
                  : 'text-zinc-500 hover:text-[#111111]'
              }
            >
              [01] TELEMETRY
            </button>
            <button
              type="button"
              onClick={() => onChangeView('arena')}
              className={
                view === 'arena'
                  ? 'font-bold text-[#0052FF]'
                  : 'text-zinc-500 hover:text-[#111111]'
              }
            >
              [02] DRILL MODULE
            </button>
          </div>

          <div className="flex items-center justify-end gap-2.5 px-4 py-3.5 font-mono text-xs whitespace-nowrap">
            <span className="font-bold text-[#FF4F00] whitespace-nowrap">
              T-{EXAM_META.daysUntilExam}D
            </span>
            <span className="bg-[#111111] px-2 py-0.5 text-white whitespace-nowrap">
              READY {EXAM_META.readinessPct}%
            </span>
          </div>
        </div>
      </header>

      {view === 'dashboard' ? (
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          {/* Exposed 1px Architectural Bento Grid — Zero Soft Floating Cards */}
          <div className="border border-[#111111] bg-white">
            {/* Top Split Row */}
            <div className="grid border-b border-[#111111] lg:grid-cols-12">
              <div className="p-6 sm:p-8 lg:col-span-8 lg:border-r lg:border-[#111111]">
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FF4F00]">
                  SYSTEM STATUS · CHỈ HUY ÔN THI
                </p>
                <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-4xl">
                  {EXAM_META.courseName}
                </h1>
                <p className="mt-2 max-w-xl text-sm text-zinc-600">
                  Mạng lưới câu hỏi được bóc tách từ {EXAM_META.documentName}. Ưu tiên xử lý các nút nghẽn sai số cao trước ngày {EXAM_META.examDateLabel}.
                </p>
              </div>

              <div className="flex flex-col justify-between bg-[#F8F9FA] p-6 lg:col-span-4">
                <div className="grid grid-cols-2 gap-4 font-mono">
                  <div>
                    <div className="text-[10px] uppercase text-zinc-500">STREAK</div>
                    <div className="text-2xl font-bold">{EXAM_META.streakDays}D</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-zinc-500">BLINDSPOTS</div>
                    <div className="text-2xl font-bold text-[#FF4F00]">
                      0{EXAM_META.activeMistakes}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onChangeView('arena')}
                  className="mt-6 flex w-full items-center justify-between bg-[#FF4F00] px-4 py-3 font-mono text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#E04600]"
                >
                  <span>START DRILL // CH.02</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Chapter Matrix Grid */}
            <div className="grid divide-y divide-[#111111] sm:grid-cols-2 sm:divide-y-0">
              {CHAPTERS_SAMPLE.map((ch, i) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onChangeView('arena')}
                  className={`flex flex-col justify-between p-6 text-left transition hover:bg-[#F8F9FA] ${
                    i % 2 === 0 ? 'sm:border-r sm:border-[#111111]' : ''
                  } ${i < 2 ? 'sm:border-b sm:border-[#111111]' : ''}`}
                >
                  <div className="flex items-center justify-between font-mono text-xs">
                    <span className="font-bold">{ch.code}</span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                        ch.status === 'weak'
                          ? 'bg-[#FF4F00] text-white'
                          : ch.status === 'medium'
                            ? 'bg-[#111111] text-white'
                            : 'border border-[#111111] text-[#111111]'
                      }`}
                    >
                      {ch.focusTag}
                    </span>
                  </div>

                  <h3 className="mt-4 text-base font-bold leading-snug">{ch.title}</h3>

                  <div className="mt-6 space-y-2">
                    <div className="flex justify-between font-mono text-xs">
                      <span className="text-zinc-500">
                        {ch.questionCount} ITEMS · {ch.avgSeconds}S AVG
                      </span>
                      <span className="font-bold">{ch.masteryPct}%</span>
                    </div>
                    <div className="h-2 w-full bg-[#E4E4E7]">
                      <div
                        className={`h-full ${
                          ch.status === 'weak' ? 'bg-[#FF4F00]' : 'bg-[#0052FF]'
                        }`}
                        style={{ width: `${ch.masteryPct}%` }}
                      />
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </main>
      ) : (
        /* Arena View — Industrial Hardware Precision */
        <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
          <div className="border border-[#111111] bg-white">
            {/* Telemetry Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#111111] bg-[#111111] px-4 py-2.5 font-mono text-xs text-white">
              <div className="flex items-center gap-3">
                <span className="text-[#FF4F00]">
                  Q.0{SAMPLE_QUESTION.index}/{SAMPLE_QUESTION.total}
                </span>
                <span>//</span>
                <span>{SAMPLE_QUESTION.chapterCode}</span>
                <span className="hidden sm:inline">· COMBO ×{SAMPLE_QUESTION.combo}</span>
              </div>
              <div className="flex items-center gap-3">
                <span>00:{SAMPLE_QUESTION.timeLeftSec}</span>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 border border-white/30 px-2 py-0.5 hover:bg-white hover:text-[#111111]"
                >
                  <BookOpen className="h-3 w-3" /> P.{SAMPLE_QUESTION.sourcePage}
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 border border-white/30 px-2 py-0.5 hover:bg-white hover:text-[#111111]"
                >
                  <Pencil className="h-3 w-3" /> EDIT
                </button>
              </div>
            </div>

            {/* Stem Area */}
            <div className="border-b border-[#111111] p-6 sm:p-8">
              <div className="mb-3 font-mono text-[11px] uppercase tracking-wider text-zinc-500">
                {SAMPLE_QUESTION.sourceSection} // {SAMPLE_QUESTION.difficultyLabel}
              </div>
              <AcademicMarkdown tone="light" content={SAMPLE_QUESTION.stemMarkdown} />

              {showHint && (
                <div className="mt-4 border-l-4 border-[#0052FF] bg-[#F4F6FF] p-3.5 text-sm">
                  <AcademicMarkdown tone="light" content={`**HINT:** ${SAMPLE_QUESTION.hint}`} />
                </div>
              )}
            </div>

            {/* Exposed Numbered Option Cells */}
            <div className="grid divide-y divide-[#111111] sm:grid-cols-2 sm:divide-y-0">
              {SAMPLE_QUESTION.options.map((opt, idx) => {
                const chosen = selectedId === opt.id;
                const isAnswer = opt.id === SAMPLE_QUESTION.correctId;

                let cellStyle = 'bg-white hover:bg-[#F8F9FA]';
                if (selectedId) {
                  if (isAnswer) cellStyle = 'bg-[#ECFDF5]';
                  else if (chosen) cellStyle = 'bg-[#FFF1EB]';
                  else cellStyle = 'bg-white opacity-45';
                }

                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedId(opt.id)}
                    className={`flex items-center gap-4 p-5 text-left transition ${cellStyle} ${
                      idx % 2 === 0 ? 'sm:border-r sm:border-[#111111]' : ''
                    } ${idx < 2 ? 'sm:border-b sm:border-[#111111]' : ''}`}
                  >
                    <span
                      className={`font-mono text-xs font-bold ${
                        selectedId && isAnswer
                          ? 'text-[#059669]'
                          : selectedId && chosen
                            ? 'text-[#FF4F00]'
                            : 'text-[#0052FF]'
                      }`}
                    >
                      0{idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <AcademicMarkdown tone="light" content={opt.latex} showWarningBadge={false} />
                    </div>
                    {selectedId && isAnswer && <Check className="h-4 w-4 text-[#059669]" />}
                  </button>
                );
              })}
            </div>

            {/* Footer Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#111111] bg-[#F8F9FA] px-4 py-3 font-mono text-xs">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowHint((v) => !v)}
                  className="inline-flex items-center gap-1 border border-[#111111] bg-white px-3 py-1.5 font-bold hover:bg-[#111111] hover:text-white"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  HINT [H]
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedId('A')}
                  className="border border-[#FF4F00] bg-white px-3 py-1.5 font-bold text-[#FF4F00] hover:bg-[#FF4F00] hover:text-white"
                >
                  TEST TRAP [A]
                </button>
              </div>
              {selectedId && (
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="inline-flex items-center gap-1 border border-[#111111] bg-white px-3 py-1.5 font-bold"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  RESET
                </button>
              )}
            </div>
          </div>

          {selectedId && (
            <section className="mt-4 border border-[#111111] bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E7] pb-3">
                <span
                  className={`font-mono text-xs font-bold uppercase ${
                    isWrong ? 'text-[#FF4F00]' : 'text-[#059669]'
                  }`}
                >
                  {isWrong ? 'DIAGNOSTIC // TRAP DETECTED' : 'DIAGNOSTIC // VERIFIED'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="inline-flex items-center gap-1.5 bg-[#0052FF] px-3 py-1.5 font-mono text-xs font-bold uppercase text-white"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  GENERATE VARIANT
                </button>
              </div>

              {isWrong && selectedOption?.trapDiagnosis && (
                <div className="mt-4 border-l-4 border-[#FF4F00] bg-[#FFF5F0] p-4 text-sm">
                  <AcademicMarkdown tone="light" content={selectedOption.trapDiagnosis} />
                </div>
              )}

              <div className="mt-4 text-sm">
                <AcademicMarkdown tone="light" content={SAMPLE_QUESTION.explanationMarkdown} />
              </div>
            </section>
          )}
        </main>
      )}
    </div>
  );
}

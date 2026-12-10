'use client';

import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  Clock,
  Flame,
  HelpCircle,
  Pencil,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Swords,
  Trophy,
  Zap,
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

const OPTION_ACCENTS: Record<
  'A' | 'B' | 'C' | 'D',
  { badge: string; softBg: string; border: string }
> = {
  A: {
    badge: 'bg-[#F43F5E] text-white',
    softBg: 'bg-[#FFF1F3]',
    border: 'border-b-[5px] border-b-[#E11D48]',
  },
  B: {
    badge: 'bg-[#2563EB] text-white',
    softBg: 'bg-[#EFF6FF]',
    border: 'border-b-[5px] border-b-[#1D4ED8]',
  },
  C: {
    badge: 'bg-[#F59E0B] text-[#18181B]',
    softBg: 'bg-[#FFFBEB]',
    border: 'border-b-[5px] border-b-[#D97706]',
  },
  D: {
    badge: 'bg-[#10B981] text-[#18181B]',
    softBg: 'bg-[#ECFDF5]',
    border: 'border-b-[5px] border-b-[#059669]',
  },
};

export function Proposal2Tactile({ view, onChangeView }: ProposalProps) {
  const [selectedId, setSelectedId] = useState<'A' | 'B' | 'C' | 'D' | null>(null);
  const [showHint, setShowHint] = useState(false);

  const selectedOption: SampleOption | undefined = SAMPLE_QUESTION.options.find(
    (o) => o.id === selectedId
  );
  const isWrong = selectedId !== null && selectedId !== SAMPLE_QUESTION.correctId;

  return (
    <div className="min-h-screen bg-[#FFFDF7] pb-24 text-[#18181B]">
      {/* Playful Tactile Top Bar */}
      <header className="border-b-2 border-[#18181B] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#F59E0B] shadow-[2px_2px_0_#18181B]">
              <Zap className="h-5 w-5 text-[#18181B]" />
            </div>
            <span className="text-lg font-black tracking-tight">ExamForge</span>
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <button
              type="button"
              onClick={() => onChangeView('dashboard')}
              className={`rounded-xl border-2 border-[#18181B] px-3.5 py-1.5 text-xs font-extrabold transition ${
                view === 'dashboard'
                  ? 'bg-[#2563EB] text-white shadow-[2px_2px_0_#18181B]'
                  : 'bg-white text-[#18181B] hover:bg-[#F4F4F5]'
              }`}
            >
              Bản đồ lộ trình
            </button>
            <button
              type="button"
              onClick={() => onChangeView('arena')}
              className={`rounded-xl border-2 border-[#18181B] px-3.5 py-1.5 text-xs font-extrabold transition ${
                view === 'arena'
                  ? 'bg-[#10B981] text-[#18181B] shadow-[2px_2px_0_#18181B]'
                  : 'bg-white text-[#18181B] hover:bg-[#F4F4F5]'
              }`}
            >
              Đấu trường Quiz
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs font-black">
            <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#18181B] bg-[#FFF0E6] px-2.5 py-1 text-[#EA580C]">
              <Flame className="h-3.5 w-3.5 fill-current" />
              {EXAM_META.streakDays}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#18181B] bg-[#FEF9C3] px-2.5 py-1 text-[#854D0E]">
              <Trophy className="h-3.5 w-3.5" />
              {EXAM_META.xpTotal} XP
            </span>
          </div>
        </div>
      </header>

      {view === 'dashboard' ? (
        <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
          {/* Action Hero Card with Hard Offset Shadow */}
          <section className="flex flex-col justify-between gap-5 rounded-3xl border-2 border-[#18181B] bg-[#EFF6FF] p-6 shadow-[5px_5px_0_#18181B] lg:flex-row lg:items-center">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#18181B] bg-[#FFBE0B] px-3 py-0.5 text-xs font-black">
                Còn {EXAM_META.daysUntilExam} ngày đến kì thi · {EXAM_META.courseName}
              </div>
              <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
                Độ sẵn sàng hiện tại: {EXAM_META.readinessPct}% — Sắp vượt mức A!
              </h1>
              <p className="max-w-xl text-sm font-medium text-[#3F3F46]">
                Chương 2 (Cảm ứng điện từ) đang là điểm nghẽn duy nhất. Chơi 1 lượt 5 câu để mở khóa chuỗi thắng mới.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onChangeView('arena')}
                className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#10B981] px-5 py-3.5 text-sm font-black text-[#18181B] shadow-[4px_4px_0_#18181B] transition hover:brightness-105 active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
              >
                <Swords className="h-4 w-4" />
                Chiến ngay Chương 2
              </button>
              <button
                type="button"
                onClick={() => onChangeView('arena')}
                className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-white px-4 py-3.5 text-sm font-extrabold shadow-[4px_4px_0_#18181B] transition active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
              >
                <ShieldAlert className="h-4 w-4 text-[#F43F5E]" />
                Gỡ {EXAM_META.activeMistakes} câu sai
              </button>
            </div>
          </section>

          {/* Brilliant-style Modular Chapter Cards */}
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-black uppercase tracking-wide">Lộ trình chinh phục 4 chương</h2>
              <span className="text-xs font-bold text-[#52525B]">Bấm vào chương để mở trận</span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {CHAPTERS_SAMPLE.map((ch, idx) => {
                const barColor =
                  ch.status === 'weak'
                    ? 'bg-[#F43F5E]'
                    : ch.status === 'medium'
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#10B981]';
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onChangeView('arena')}
                    className="group flex flex-col justify-between rounded-2xl border-2 border-[#18181B] bg-white p-5 text-left shadow-[4px_4px_0_#18181B] transition hover:-translate-y-0.5 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-lg border-2 border-[#18181B] bg-[#F4F4F5] px-2.5 py-0.5 font-mono text-xs font-black">
                          MỐC 0{idx + 1}
                        </span>
                        <span
                          className={`rounded-full border border-[#18181B] px-2.5 py-0.5 text-[11px] font-black ${
                            ch.status === 'weak'
                              ? 'bg-[#FFE4E6] text-[#BE123C]'
                              : ch.status === 'medium'
                                ? 'bg-[#FEF3C7] text-[#92400E]'
                                : 'bg-[#D1FAE5] text-[#065F46]'
                          }`}
                        >
                          {ch.focusTag}
                        </span>
                      </div>
                      <h3 className="mt-3 text-base font-extrabold leading-snug group-hover:text-[#2563EB]">
                        {ch.title}
                      </h3>
                    </div>

                    <div className="mt-4 space-y-1.5">
                      <div className="flex justify-between text-xs font-bold">
                        <span className="text-[#52525B]">{ch.questionCount} câu · ~{ch.avgSeconds}s</span>
                        <span>{ch.masteryPct}%</span>
                      </div>
                      <div className="h-3 w-full overflow-hidden rounded-full border-2 border-[#18181B] bg-[#F4F4F5]">
                        <div className={`h-full ${barColor}`} style={{ width: `${ch.masteryPct}%` }} />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </main>
      ) : (
        /* Arena View — Crisp White Stem + Tactile Color-Lipped Quiz Cards */
        <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
          {/* Energy HUD */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#18181B] bg-white px-4 py-3 shadow-[3px_3px_0_#18181B]">
            <div className="flex items-center gap-3">
              <span className="rounded-xl border-2 border-[#18181B] bg-[#FFBE0B] px-3 py-1 text-xs font-black">
                Câu {SAMPLE_QUESTION.index}/{SAMPLE_QUESTION.total}
              </span>
              <span className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#FFF0E6] px-2.5 py-1 text-xs font-black text-[#EA580C]">
                <Flame className="h-3.5 w-3.5 fill-current" /> Combo {SAMPLE_QUESTION.combo} · {SAMPLE_QUESTION.multiplier}
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs font-black">
              <span className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#F4F4F5] px-2.5 py-1">
                <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
                00:{SAMPLE_QUESTION.timeLeftSec}
              </span>
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-white px-2.5 py-1 hover:bg-[#EFF6FF]"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#2563EB]" />
                Tr.{SAMPLE_QUESTION.sourcePage}
              </button>
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-white px-2.5 py-1 hover:bg-[#FEF3C7]"
              >
                <Pencil className="h-3.5 w-3.5" />
                Sửa
              </button>
            </div>
          </div>

          {/* Question Box */}
          <section className="rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-[5px_5px_0_#18181B] sm:p-7">
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-extrabold">
              <span className="rounded-lg bg-[#18181B] px-2.5 py-1 text-white">
                {SAMPLE_QUESTION.chapterTitle}
              </span>
              <span className="rounded-lg border border-[#18181B] bg-[#FFE4E6] px-2.5 py-1 text-[#BE123C]">
                {SAMPLE_QUESTION.difficultyLabel}
              </span>
            </div>

            <AcademicMarkdown tone="light" content={SAMPLE_QUESTION.stemMarkdown} />

            {showHint && (
              <div className="mt-4 rounded-2xl border-2 border-[#18181B] bg-[#FEF9C3] p-3.5 text-sm">
                <AcademicMarkdown tone="light" content={`**Mẹo giải:** ${SAMPLE_QUESTION.hint}`} />
              </div>
            )}
          </section>

          {/* 2x2 Tactile Answer Tiles — High-Contrast Text on Clean Surface + Vivid Color Lip */}
          <div className="mt-5 grid gap-3.5 sm:grid-cols-2">
            {SAMPLE_QUESTION.options.map((opt) => {
              const accent = OPTION_ACCENTS[opt.id];
              const isChosen = selectedId === opt.id;
              const isAnswer = opt.id === SAMPLE_QUESTION.correctId;

              let tileClass = `${accent.softBg} ${accent.border} border-2 border-[#18181B] hover:-translate-y-0.5`;
              if (selectedId) {
                if (isAnswer) {
                  tileClass = 'bg-[#D1FAE5] border-2 border-[#18181B] border-b-[5px] border-b-[#059669]';
                } else if (isChosen) {
                  tileClass = 'bg-[#FFE4E6] border-2 border-[#18181B] border-b-[5px] border-b-[#E11D48]';
                } else {
                  tileClass = 'bg-white border-2 border-[#D4D4D8] opacity-55';
                }
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedId(opt.id)}
                  className={`flex min-h-[76px] items-center gap-3.5 rounded-2xl p-4 text-left transition active:translate-y-[2px] ${tileClass}`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#18181B] text-sm font-black ${accent.badge}`}
                  >
                    {opt.id}
                  </span>
                  <div className="min-w-0 flex-1 font-semibold">
                    <AcademicMarkdown tone="light" content={opt.latex} showWarningBadge={false} />
                  </div>
                  {selectedId && isAnswer && (
                    <Check className="h-5 w-5 shrink-0 text-[#059669]" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Power-ups */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowHint((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-white px-3 py-1.5 text-xs font-extrabold shadow-[2px_2px_0_#18181B] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
              >
                <HelpCircle className="h-3.5 w-3.5 text-[#2563EB]" />
                Gợi ý bản chất
              </button>
              <button
                type="button"
                onClick={() => setSelectedId('A')}
                className="rounded-xl border-2 border-[#18181B] bg-[#FFE4E6] px-3 py-1.5 text-xs font-extrabold"
              >
                Bấm thử bẫy A
              </button>
            </div>

            {selectedId && (
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-white px-3 py-1.5 text-xs font-extrabold"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Chọn lại
              </button>
            )}
          </div>

          {/* Coaching Diagnostic Drawer */}
          {selectedId && (
            <section className="mt-5 rounded-3xl border-2 border-[#18181B] bg-white p-6 shadow-[5px_5px_0_#18181B]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`rounded-full border-2 border-[#18181B] px-3 py-1 text-xs font-black ${
                    isWrong ? 'bg-[#FFE4E6] text-[#BE123C]' : 'bg-[#D1FAE5] text-[#065F46]'
                  }`}
                >
                  {isWrong ? 'SẬP BẪY ĐỀ THI' : 'CHUẨN XÁC TUYỆT ĐỐI · +160 XP'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#FFBE0B] px-3.5 py-1.5 text-xs font-black shadow-[2px_2px_0_#18181B]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Phục thù câu mới
                </button>
              </div>

              {isWrong && selectedOption?.trapDiagnosis && (
                <div className="mt-4 rounded-2xl border-2 border-[#18181B] bg-[#FFF1F3] p-4 text-sm">
                  <AcademicMarkdown tone="light" content={selectedOption.trapDiagnosis} />
                </div>
              )}

              <div className="mt-4 rounded-2xl border-2 border-[#18181B] bg-[#F8FAFC] p-4 text-sm">
                <p className="mb-1.5 text-xs font-black uppercase tracking-wider text-[#2563EB]">
                  Giải thích từng bước
                </p>
                <AcademicMarkdown tone="light" content={SAMPLE_QUESTION.explanationMarkdown} />
              </div>
            </section>
          )}
        </main>
      )}
    </div>
  );
}

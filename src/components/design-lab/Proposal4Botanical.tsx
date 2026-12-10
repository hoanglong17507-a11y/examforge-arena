'use client';

import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  Clock,
  Coffee,
  HelpCircle,
  Leaf,
  Pencil,
  Play,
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

export function Proposal4Botanical({ view, onChangeView }: ProposalProps) {
  const [selectedId, setSelectedId] = useState<'A' | 'B' | 'C' | 'D' | null>(null);
  const [showHint, setShowHint] = useState(false);

  const selectedOption: SampleOption | undefined = SAMPLE_QUESTION.options.find(
    (o) => o.id === selectedId
  );
  const isWrong = selectedId !== null && selectedId !== SAMPLE_QUESTION.correctId;

  return (
    <div className="min-h-screen bg-[#F2F5EE] pb-24 text-[#1C2A24]">
      {/* Calm Organic Header */}
      <header className="px-4 pt-5 sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 rounded-2xl border border-[#D8E0CE] bg-[#FAFBF8] px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1D4D3B] text-[#F2F5EE]">
              <Leaf className="h-4 w-4" />
            </div>
            <span className="font-semibold tracking-tight text-[#1C2A24]">
              ExamForge Study Room
            </span>
          </div>

          <div className="hidden items-center gap-1 rounded-xl bg-[#EAF0E3] p-1 text-xs font-medium md:flex">
            <button
              type="button"
              onClick={() => onChangeView('dashboard')}
              className={`rounded-lg px-3.5 py-1.5 transition ${
                view === 'dashboard'
                  ? 'bg-white text-[#1D4D3B] shadow-sm font-semibold'
                  : 'text-[#4D6357] hover:text-[#1C2A24]'
              }`}
            >
              Góc tổng quan
            </button>
            <button
              type="button"
              onClick={() => onChangeView('arena')}
              className={`rounded-lg px-3.5 py-1.5 transition ${
                view === 'arena'
                  ? 'bg-white text-[#1D4D3B] shadow-sm font-semibold'
                  : 'text-[#4D6357] hover:text-[#1C2A24]'
              }`}
            >
              Phòng luyện tập dịu mắt
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#4D6357]">
            <span className="rounded-full bg-[#EAF0E3] px-3 py-1 font-medium text-[#1D4D3B]">
              Còn {EXAM_META.daysUntilExam} ngày thi
            </span>
          </div>
        </div>
      </header>

      {view === 'dashboard' ? (
        <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-8">
          {/* Asymmetric Cozy Bento Grid */}
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Main Readiness Sanctuary Card */}
            <section className="flex flex-col justify-between rounded-[24px] border border-[#D8E0CE] bg-[#FAFBF8] p-6 sm:p-8 lg:col-span-8">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E3EDE6] px-3 py-1 text-xs font-medium text-[#1D4D3B]">
                  Học chậm mà chắc · {EXAM_META.courseName}
                </span>
                <h1 className="pt-1 text-2xl font-bold tracking-tight text-[#1C2A24] sm:text-3xl">
                  Bạn đã vững {EXAM_META.readinessPct}% kiến thức trọng tâm
                </h1>
                <p className="max-w-xl text-sm leading-relaxed text-[#4D6357]">
                  Không cần vội vàng: hãy dành 1 phiên 25 phút xử lý gọn Chương 2 để gỡ toàn bộ {EXAM_META.activeMistakes} điểm mù còn lại.
                </p>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onChangeView('arena')}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#1D4D3B] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#163D2E]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Bắt đầu phiên ôn 10 câu
                </button>
                <span className="text-xs text-[#5C7265]">
                  Chuỗi học đều đặn: <strong>{EXAM_META.streakDays} ngày</strong>
                </span>
              </div>
            </section>

            {/* Built-in Lo-Fi Focus Desk Widget */}
            <aside className="flex flex-col justify-between rounded-[24px] border border-[#D8E0CE] bg-[#E9EFE2] p-6 lg:col-span-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4D3B]">
                  <Coffee className="h-4 w-4" />
                  Bàn tập trung
                </span>
                <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-medium text-[#4D6357]">
                  Đã xong {EXAM_META.pomodoroCompleted} phiên
                </span>
              </div>

              <div className="my-5 text-center">
                <div className="font-mono text-4xl font-bold tracking-tight text-[#1C2A24]">
                  25:00
                </div>
                <p className="mt-1 text-xs text-[#4D6357]">Đồng hồ Pomodoro · Sâu</p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D4D3B] py-2 text-xs font-semibold text-white"
                >
                  <Clock className="h-3.5 w-3.5" /> Bắt đầu
                </button>
                <button
                  type="button"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white py-2 text-xs font-semibold text-[#1C2A24]"
                >
                  <Volume2 className="h-3.5 w-3.5 text-[#1D4D3B]" /> Tiếng mưa
                </button>
              </div>
            </aside>
          </div>

          {/* Soft Organic Chapter Cards */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CHAPTERS_SAMPLE.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => onChangeView('arena')}
                className="flex flex-col justify-between rounded-[22px] border border-[#D8E0CE] bg-[#FAFBF8] p-5 text-left transition hover:border-[#1D4D3B]"
              >
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-[#62786B]">{ch.code}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        ch.status === 'weak'
                          ? 'bg-[#FCE8E6] text-[#BC4749]'
                          : ch.status === 'medium'
                            ? 'bg-[#FEF3DB] text-[#A16207]'
                            : 'bg-[#E3EDE6] text-[#1D4D3B]'
                      }`}
                    >
                      {ch.focusTag}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-semibold leading-snug text-[#1C2A24]">
                    {ch.title}
                  </h3>
                </div>

                <div className="mt-5 space-y-1.5">
                  <div className="flex justify-between text-xs text-[#5C7265]">
                    <span>{ch.questionCount} câu</span>
                    <span className="font-semibold text-[#1C2A24]">{ch.masteryPct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#E5EBDD]">
                    <div
                      className={`h-full rounded-full ${
                        ch.status === 'weak'
                          ? 'bg-[#BC4749]'
                          : ch.status === 'medium'
                            ? 'bg-[#C68B2C]'
                            : 'bg-[#1D4D3B]'
                      }`}
                      style={{ width: `${ch.masteryPct}%` }}
                    />
                  </div>
                </div>
              </button>
            ))}
          </section>
        </main>
      ) : (
        /* Arena View — Low-Anxiety Reading Room */
        <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#4D6357]">
            <span>
              Câu <strong>{SAMPLE_QUESTION.index}</strong> / {SAMPLE_QUESTION.total} ·{' '}
              {SAMPLE_QUESTION.chapterTitle}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-full border border-[#D8E0CE] bg-[#FAFBF8] px-3 py-1 font-medium text-[#1C2A24]"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#1D4D3B]" />
                Trang {SAMPLE_QUESTION.sourcePage}
              </button>
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-full border border-[#D8E0CE] bg-[#FAFBF8] px-3 py-1 font-medium text-[#1C2A24]"
              >
                <Pencil className="h-3.5 w-3.5" />
                Sửa câu
              </button>
            </div>
          </div>

          <section className="rounded-[26px] border border-[#D8E0CE] bg-[#FAFBF8] p-6 sm:p-8">
            <p className="mb-3 text-xs font-medium text-[#5C7265]">
              {SAMPLE_QUESTION.sourceSection}
            </p>

            <AcademicMarkdown tone="light" content={SAMPLE_QUESTION.stemMarkdown} />

            {showHint && (
              <div className="mt-4 rounded-2xl bg-[#EAF0E3] p-4 text-sm text-[#1D4D3B]">
                <AcademicMarkdown tone="light" content={`**Gợi ý nhẹ:** ${SAMPLE_QUESTION.hint}`} />
              </div>
            )}

            <div className="mt-6 space-y-3">
              {SAMPLE_QUESTION.options.map((opt) => {
                const chosen = selectedId === opt.id;
                const isAnswer = opt.id === SAMPLE_QUESTION.correctId;

                let cardStyle = 'border-[#D8E0CE] bg-white hover:border-[#1D4D3B]';
                if (selectedId) {
                  if (isAnswer) {
                    cardStyle = 'border-[#1D4D3B] bg-[#E3EDE6]';
                  } else if (chosen) {
                    cardStyle = 'border-[#BC4749] bg-[#FCE8E6]';
                  } else {
                    cardStyle = 'border-[#E5EBDD] bg-white/60 opacity-60';
                  }
                }

                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedId(opt.id)}
                    className={`flex w-full items-center gap-3.5 rounded-2xl border p-4 text-left transition ${cardStyle}`}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EAF0E3] text-xs font-bold text-[#1D4D3B]">
                      {opt.id}
                    </span>
                    <div className="min-w-0 flex-1">
                      <AcademicMarkdown tone="light" content={opt.latex} showWarningBadge={false} />
                    </div>
                    {selectedId && isAnswer && (
                      <Check className="h-4 w-4 shrink-0 text-[#1D4D3B]" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2 pt-2 text-xs">
              <button
                type="button"
                onClick={() => setShowHint((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF0E3] px-3.5 py-1.5 font-medium text-[#1D4D3B]"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                Xem gợi ý
              </button>
              <button
                type="button"
                onClick={() => setSelectedId('A')}
                className="rounded-full bg-[#FCE8E6] px-3.5 py-1.5 font-medium text-[#BC4749]"
              >
                Thử chọn đáp án sai A
              </button>
              {selectedId && (
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#D8E0CE] bg-white px-3.5 py-1.5 font-medium text-[#4D6357]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Làm lại
                </button>
              )}
            </div>
          </section>

          {selectedId && (
            <section className="mt-4 rounded-[26px] border border-[#D8E0CE] bg-[#FAFBF8] p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[#1C2A24]">
                  {isWrong ? 'Cùng xem lại chỗ dễ nhầm nhé' : 'Rất tốt — Bạn đã nhớ đúng dấu!'}
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1D4D3B] px-3.5 py-1.5 text-xs font-semibold text-white"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Tạo 1 câu tương tự
                </button>
              </div>

              {isWrong && selectedOption?.trapDiagnosis && (
                <div className="mt-3 rounded-2xl bg-[#FCE8E6] p-4 text-sm text-[#7F1D1D]">
                  <AcademicMarkdown tone="light" content={selectedOption.trapDiagnosis} />
                </div>
              )}

              <div className="mt-4 rounded-2xl bg-white p-4 text-sm">
                <AcademicMarkdown tone="light" content={SAMPLE_QUESTION.explanationMarkdown} />
              </div>
            </section>
          )}
        </main>
      )}
    </div>
  );
}

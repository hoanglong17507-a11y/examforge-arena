'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSafeLiveQuery } from '@/lib/db/hooks';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  FileJson,
  FileText,
  Flame,
  KeyRound,
  Layers,
  ShieldAlert,
  Skull,
  Sparkles,
  Swords,
  Volume2,
  Zap,
} from 'lucide-react';
import { db } from '@/lib/db/dexie';
import { AcademicMarkdown } from '@/components/academic/AcademicMarkdown';
import { MasteryHeatmap } from '@/components/analytics/MasteryHeatmap';
import { useArena } from '@/components/providers/ArenaProvider';
import { soundEngine } from '@/lib/audio/soundEngine';
import {
  buildSrsRescueQueue,
  getDaysUntilExam,
  setExamDateInStats,
} from '@/lib/engine/srsEngine';
import { saveArenaLaunchConfig } from '@/lib/engine/sessionConfig';
import type { ArenaMode } from '@/types/arena';

const MODE_LABEL: Record<ArenaMode, string> = {
  standard: 'Đấu Trường',
  sudden_death: 'Sinh Tồn 90s',
  boss: 'Đấu Trùm',
  redemption: 'Xóa Điểm Mù',
};

const STRESS_TEST_VALID_LATEX = `${String.raw`
Biểu thức inline: $E_n = \frac{n^2 \pi^2 \hbar^2}{2 m L^2}$ với $n \in \mathbb{N}^*$.

$$J(r,\theta,\varphi) = \det \begin{pmatrix} \sin\varphi\cos\theta & r\cos\varphi\cos\theta & -r\sin\varphi\sin\theta \\ \sin\varphi\sin\theta & r\cos\varphi\sin\theta & r\sin\varphi\cos\theta \\ \cos\varphi & -r\sin\varphi & 0 \end{pmatrix} = r^2\sin\varphi$$

$$\oint_{\partial S} \vec{B}\cdot\mathrm{d}\vec{l} = \iint_S \left(\nabla \times \vec{B}\right)\cdot\mathrm{d}\vec{A} = \mu_0 I_{\text{enc}} + \mu_0\varepsilon_0 \frac{\mathrm{d}}{\mathrm{d}t}\iint_S \vec{E}\cdot\mathrm{d}\vec{A}$$

| Đại lượng | Ký hiệu | Đơn vị SI |
| :--- | :---: | :---: |
| Từ thông | $\Phi_B$ | $\text{Wb}$ |
| Suất điện động | $\mathcal{E}$ | $\text{V}$ |
`}

\`\`\`ts
const maxEmf = N * B0 * A * omega * Math.cos(theta); // Volt (SI)
\`\`\``;

const STRESS_TEST_BROKEN_LATEX = String.raw`$$\oint_C \frac{1}{x+1 \mathrm{d}x$$`;

export default function DashboardPage() {
  const router = useRouter();
  const { hasApiKey, openSettingsModal } = useArena();

  const documents = useSafeLiveQuery(() => db.documents.toArray(), [], []);
  const topics = useSafeLiveQuery(
    () => db.topics.orderBy('orderIndex').toArray(),
    [],
    []
  );
  const questionsRaw = useSafeLiveQuery(() => db.questions.toArray(), [], []);
  const questions = useMemo(
    () => questionsRaw.filter((q) => !q.parentQuestionId),
    [questionsRaw]
  );
  const attempts = useSafeLiveQuery(() => db.attempts.toArray(), [], []);
  const mistakes = useSafeLiveQuery(() => db.mistakes.toArray(), [], []);
  const activeMistakes = useMemo(
    () => mistakes.filter((m) => m.status !== 'cleared'),
    [mistakes]
  );
  const sessionsRaw = useSafeLiveQuery(
    () => db.studySessions.toArray(),
    [],
    []
  );
  const recentSessions = useMemo(
    () => [...sessionsRaw].sort((a, b) => b.startedAt - a.startedAt).slice(0, 6),
    [sessionsRaw]
  );
  const userStats = useSafeLiveQuery(
    () => db.userStats.get('singleton'),
    [],
    undefined
  );

  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [customBrokenLatex, setCustomBrokenLatex] = useState(
    STRESS_TEST_BROKEN_LATEX
  );

  const daysUntilExam = getDaysUntilExam(userStats?.examDate);
  const srsRescueQueue = useMemo(
    () => buildSrsRescueQueue(questions, attempts, mistakes, topics, 10),
    [questions, attempts, mistakes, topics]
  );

  const handleLaunchExamRescue = () => {
    if (srsRescueQueue.length === 0) return;
    soundEngine.playPowerUp();
    saveArenaLaunchConfig({
      mode: 'redemption',
      pace: 'exam_pressure',
      secondsPerQuestion: 45,
      topicIds: topics.map((t) => t.id),
      difficulties: [1, 2, 3],
      questionTypes: [
        'single_choice',
        'multi_choice',
        'short_answer',
        'spot_the_error',
      ],
      feynmanOnly: false,
      questionIds: srsRescueQueue.map((item) => item.question.id),
      createdAt: Date.now(),
    });
    router.push('/arena?mode=redemption');
  };

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="rounded-2xl border border-arena-border bg-gradient-to-br from-arena-surface via-arena-surface to-[#192340] p-5 shadow-arena-glow sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-arena-electric/40 bg-arena-electric/15 px-3 py-1 text-xs font-semibold text-sky-200">
              <Sparkles className="h-3.5 w-3.5 text-arena-amber" />
              <span>ExamForge Arena · Local-First High-Energy Study</span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Trung Tâm Chỉ Huy Ôn Thi Cuối Kì
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
              Theo dõi Bản Đồ Nhiệt độ thành thạo từng chương, phát hiện điểm
              mù tư duy và bứt tốc phản xạ phòng thi với Quizizz Arena &amp; Đấu
              Trùm Cuối Kì.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/lobby"
              className="inline-flex items-center gap-2 rounded-xl border-b-4 border-arena-electricDark bg-arena-electric px-4 py-2.5 text-xs font-extrabold text-white transition hover:brightness-105 active:translate-y-0.5"
            >
              <Swords className="h-4 w-4" />
              Vào Sảnh Đấu
            </Link>
            <Link
              href="/arena?mode=sudden_death"
              className="inline-flex items-center gap-2 rounded-xl border-b-4 border-arena-amberDark bg-arena-amber px-4 py-2.5 text-xs font-extrabold text-arena-canvas transition hover:brightness-105 active:translate-y-0.5"
            >
              <Zap className="h-4 w-4" />
              Sinh Tồn 90s
            </Link>
            <Link
              href="/boss"
              className="inline-flex items-center gap-2 rounded-xl border-b-4 border-arena-coralDark bg-arena-coral px-4 py-2.5 text-xs font-extrabold text-white transition hover:brightness-105 active:translate-y-0.5"
            >
              <Skull className="h-4 w-4" />
              Đấu Trùm
            </Link>
          </div>
        </div>
      </section>

      {/* Live Stats Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-arena-border bg-arena-surface p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Tài liệu</span>
            <BookOpen className="h-4 w-4 text-arena-electric" />
          </div>
          <p
            data-testid="stat-documents"
            className="mt-1.5 font-mono text-2xl font-extrabold text-white"
          >
            {documents.length}
          </p>
        </div>

        <div className="rounded-xl border border-arena-border bg-arena-surface p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Chương mục</span>
            <Layers className="h-4 w-4 text-violet-400" />
          </div>
          <p
            data-testid="stat-topics"
            className="mt-1.5 font-mono text-2xl font-extrabold text-white"
          >
            {topics.length}
          </p>
        </div>

        <div className="rounded-xl border border-arena-border bg-arena-surface p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Ngân hàng câu</span>
            <Database className="h-4 w-4 text-arena-emerald" />
          </div>
          <p
            data-testid="stat-questions"
            className="mt-1.5 font-mono text-2xl font-extrabold text-white"
          >
            {questions.length}
          </p>
        </div>

        <div className="rounded-xl border border-arena-border bg-arena-surface p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Lượt giải</span>
            <CheckCircle2 className="h-4 w-4 text-sky-400" />
          </div>
          <p
            data-testid="stat-attempts"
            className="mt-1.5 font-mono text-2xl font-extrabold text-white"
          >
            {attempts.length}
          </p>
        </div>

        <div className="rounded-xl border border-arena-border bg-arena-surface p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Điểm mù</span>
            <ShieldAlert className="h-4 w-4 text-arena-coral" />
          </div>
          <p
            data-testid="stat-mistakes"
            className="mt-1.5 font-mono text-2xl font-extrabold text-white"
          >
            {activeMistakes.length}
          </p>
        </div>

        <div className="rounded-xl border border-arena-border bg-arena-surface p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>XP / Boss hạ</span>
            <Flame className="h-4 w-4 text-arena-fire" />
          </div>
          <p
            data-testid="stat-xp"
            className="mt-1.5 font-mono text-2xl font-extrabold text-amber-300"
          >
            {userStats?.totalXp ?? 0}
            <span className="ml-1.5 text-xs font-normal text-slate-400">
              ({userStats?.bossesDefeated ?? 0}💀)
            </span>
          </p>
        </div>
      </section>

      {/* Mastery Heatmap & Exam Readiness */}
      <MasteryHeatmap
        topics={topics}
        activeMistakesCount={activeMistakes.length}
      />

      {/* Exam Countdown & SRS Rescue Mode */}
      <section className="rounded-2xl border border-amber-500/40 bg-gradient-to-r from-arena-surface via-[#241B1A] to-arena-surface p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-300">
              <CalendarClock className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-extrabold text-white">
                  Đếm Ngược Ngày Thi &amp; Cứu Nguy Sát Giờ Thi (SRS)
                </h2>
                {daysUntilExam !== null ? (
                  <span
                    data-testid="exam-countdown-badge"
                    className={`rounded-lg px-2.5 py-0.5 font-mono text-xs font-extrabold ${
                      daysUntilExam <= 3
                        ? 'bg-rose-500 text-white'
                        : 'bg-amber-500/25 text-amber-200'
                    }`}
                  >
                    {daysUntilExam > 0
                      ? `Còn ${daysUntilExam} ngày`
                      : daysUntilExam === 0
                        ? 'HÔM NAY THI!'
                        : 'Đã qua ngày thi'}
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-xs text-slate-300">
                Tự động gom câu đến hạn SRS, câu từng sai nhiều lần và câu trả
                lời đúng nhưng quá chậm (&gt;18s) để ôn gấp trước giờ G.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-2 rounded-xl border border-arena-border bg-arena-canvas px-3 py-2 text-xs text-slate-300">
              <span>Ngày thi:</span>
              <input
                type="date"
                value={userStats?.examDate ?? ''}
                onChange={(e) => void setExamDateInStats(e.target.value)}
                aria-label="Chọn ngày thi cuối kì"
                data-testid="exam-date-input"
                className="bg-transparent font-mono text-xs font-bold text-white focus:outline-none"
              />
            </label>

            <button
              type="button"
              disabled={srsRescueQueue.length === 0}
              onClick={handleLaunchExamRescue}
              data-testid="srs-rescue-btn"
              className="inline-flex items-center gap-2 rounded-xl border-b-4 border-arena-amberDark bg-arena-amber px-4 py-2.5 text-xs font-extrabold text-arena-canvas transition hover:brightness-105 active:translate-y-0.5 disabled:opacity-50"
            >
              <Zap className="h-4 w-4" />
              Cứu nguy sát ngày thi ({srsRescueQueue.length} câu)
            </button>

            <Link
              href="/cheatsheet"
              className="inline-flex items-center gap-1.5 rounded-xl border border-arena-emerald/45 bg-arena-emerald/15 px-3.5 py-2.5 text-xs font-extrabold text-emerald-200 hover:bg-arena-emerald/25"
            >
              <FileText className="h-4 w-4" />
              Tờ Tóm Tắt A4
            </Link>
          </div>
        </div>
      </section>

      {/* Quick Actions + Recent Study Sessions */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Recent Sessions */}
        <div className="rounded-2xl border border-arena-border bg-arena-surface p-5 lg:col-span-7">
          <h2 className="mb-3 text-base font-extrabold text-white">
            Nhật Ký Các Trận Đấu Gần Đây
          </h2>

          {recentSessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-arena-border bg-arena-canvas/50 p-6 text-center text-xs text-slate-400">
              Chưa có phiên đấu nào được lưu. Hãy bắt đầu 1 trận tại Sảnh Đấu
              hoặc Đấu Trùm!
            </div>
          ) : (
            <div className="space-y-2">
              {recentSessions.map((s) => {
                const acc =
                  s.totalQuestions > 0
                    ? Math.round((s.correctCount / s.totalQuestions) * 100)
                    : 0;
                return (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-arena-border bg-arena-canvas/70 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-arena-elevated px-2 py-0.5 font-bold text-sky-300">
                        {MODE_LABEL[s.mode]}
                      </span>
                      <span className="font-mono text-slate-200">
                        {s.correctCount}/{s.totalQuestions} đúng ({acc}%)
                      </span>
                      {s.bossDefeated ? (
                        <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                          Hạ Boss
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-3 font-mono text-slate-400">
                      <span>Combo {s.maxCombo}</span>
                      <span className="font-bold text-amber-300">
                        +{s.score} điểm
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* System Shortcuts */}
        <div className="space-y-3 rounded-2xl border border-arena-border bg-arena-surface p-5 lg:col-span-5">
          <h2 className="text-base font-extrabold text-white">
            Công Cụ &amp; Sao Lưu Cục Bộ
          </h2>
          <div className="grid grid-cols-1 gap-2.5">
            <Link
              href="/library"
              className="flex items-center justify-between rounded-xl border border-arena-border bg-arena-canvas/70 px-4 py-3 text-xs font-bold text-white hover:border-arena-electric"
            >
              <span className="inline-flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-arena-electric" />
                Nạp giáo trình PDF / Ảnh mới
              </span>
              <span className="text-slate-400">→</span>
            </Link>

            <Link
              href="/vault"
              className="flex items-center justify-between rounded-xl border border-arena-border bg-arena-canvas/70 px-4 py-3 text-xs font-bold text-white hover:border-arena-coral"
            >
              <span className="inline-flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-arena-coral" />
                Kho Lỗi Sai &amp; Sửa câu hỏi ({activeMistakes.length} điểm mù)
              </span>
              <span className="text-slate-400">→</span>
            </Link>

            <button
              type="button"
              onClick={() => openSettingsModal('api')}
              className="flex items-center justify-between rounded-xl border border-arena-border bg-arena-canvas/70 px-4 py-3 text-xs font-bold text-white hover:border-arena-amber"
            >
              <span className="inline-flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-arena-amber" />
                {hasApiKey ? 'Quản lý Gemini API Key' : 'Nhập Gemini API Key (BYOK)'}
              </span>
              <span className="text-slate-400">Mở</span>
            </button>

            <button
              type="button"
              onClick={() => openSettingsModal('backup')}
              className="flex items-center justify-between rounded-xl border border-arena-border bg-arena-canvas/70 px-4 py-3 text-xs font-bold text-white hover:border-arena-emerald"
            >
              <span className="inline-flex items-center gap-2">
                <FileJson className="h-4 w-4 text-arena-emerald" />
                Export / Import toàn bộ dữ liệu (.json)
              </span>
              <span className="text-slate-400">Mở</span>
            </button>
          </div>
        </div>
      </section>

      {/* Collapsible KaTeX & Web Audio Diagnostics */}
      <section className="rounded-2xl border border-arena-border bg-arena-surface">
        <button
          type="button"
          onClick={() => setShowDiagnostics((prev) => !prev)}
          className="flex w-full items-center justify-between px-5 py-3.5 text-left text-xs font-bold text-slate-300 hover:text-white"
        >
          <span>
            Kiểm Định Kỹ Thuật (KaTeX Ma trận/Tích phân, MathErrorBoundary &amp; Web Audio Lab)
          </span>
          {showDiagnostics ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </button>

        {showDiagnostics ? (
          <div className="grid grid-cols-1 gap-5 border-t border-arena-border p-5 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-8">
              <div className="rounded-xl border border-arena-border bg-arena-canvas/75 p-4">
                <AcademicMarkdown content={STRESS_TEST_VALID_LATEX} />
              </div>
              <div className="rounded-xl border border-amber-500/35 bg-amber-950/15 p-3">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <AlertTriangle className="h-4 w-4" />
                  Thử nghiệm LaTeX thiếu ngoặc {'}'}
                </div>
                <textarea
                  value={customBrokenLatex}
                  onChange={(e) => setCustomBrokenLatex(e.target.value)}
                  rows={2}
                  className="mb-2 w-full rounded-lg border border-arena-border bg-arena-canvas px-3 py-2 font-mono text-xs text-amber-200"
                />
                <AcademicMarkdown content={customBrokenLatex} />
              </div>
            </div>

            <div className="space-y-3 lg:col-span-4">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Volume2 className="h-4 w-4 text-arena-electric" />
                Kiểm tra âm thanh tổng hợp
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => soundEngine.playCorrect(5)}
                  className="rounded-xl border-b-4 border-arena-emeraldDark bg-arena-emerald px-3 py-2 text-xs font-bold text-arena-canvas"
                >
                  Combo x5
                </button>
                <button
                  type="button"
                  onClick={() => soundEngine.playBossHit(true)}
                  className="rounded-xl border-b-4 border-arena-electricDark bg-arena-electric px-3 py-2 text-xs font-bold text-white"
                >
                  Boss Crit
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}

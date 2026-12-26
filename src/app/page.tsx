'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSafeLiveQuery } from '@/lib/db/hooks';
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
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
  Wrench,
  Zap,
} from 'lucide-react';
import { db, getTodayIsoDate } from '@/lib/db/dexie';
import { MasteryHeatmap } from '@/components/analytics/MasteryHeatmap';
import { CourseSwitcherBar } from '@/components/courses/CourseSwitcherBar';
import { DashboardPetWidget } from '@/components/pets/DashboardPetWidget';
import { useArena } from '@/components/providers/ArenaProvider';
import { soundEngine } from '@/lib/audio/soundEngine';
import {
  ALL_COURSES_ID,
  filterScopeByCourse,
  getActiveCourses,
  resolveEffectiveExamDate,
  UNASSIGNED_COURSE_ID,
  updateCourse,
} from '@/lib/engine/courseManager';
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
  blitz: '60s Cấp Tốc',
  boss: 'Đấu Trùm',
  redemption: 'Xóa Điểm Mù',
  mock_exam: 'Thi Thử',
};

export default function DashboardPage() {
  const router = useRouter();
  const { activeCourseId, hasApiKey, openSettingsModal } = useArena();

  const allDocuments = useSafeLiveQuery(
    () => db.documents.orderBy('createdAt').reverse().toArray(),
    [],
    []
  );
  const allTopics = useSafeLiveQuery(
    () => db.topics.orderBy('orderIndex').toArray(),
    [],
    []
  );
  const questionsRaw = useSafeLiveQuery(() => db.questions.toArray(), [], []);
  const allQuestions = useMemo(
    () => questionsRaw.filter((q) => !q.parentQuestionId),
    [questionsRaw]
  );
  const attempts = useSafeLiveQuery(() => db.attempts.toArray(), [], []);
  const mistakes = useSafeLiveQuery(() => db.mistakes.toArray(), [], []);
  const allActiveMistakes = useMemo(
    () => mistakes.filter((m) => m.status !== 'cleared'),
    [mistakes]
  );
  const sessionsRaw = useSafeLiveQuery(
    () => db.studySessions.toArray(),
    [],
    []
  );
  const userStats = useSafeLiveQuery(
    () => db.userStats.get('singleton'),
    [],
    undefined
  );

  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const courses = useMemo(() => getActiveCourses(userStats), [userStats]);
  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === activeCourseId),
    [courses, activeCourseId]
  );

  const scoped = useMemo(
    () =>
      filterScopeByCourse({
        activeCourseId,
        courses,
        documents: allDocuments,
        topics: allTopics,
        questions: allQuestions,
        mistakes: allActiveMistakes,
      }),
    [activeCourseId, courses, allDocuments, allTopics, allQuestions, allActiveMistakes]
  );

  const documents = scoped.documents;
  const topics = scoped.topics;
  const questions = scoped.questions;
  const activeMistakes = scoped.mistakes;

  const topicIdSet = useMemo(
    () => new Set(topics.map((t) => t.id)),
    [topics]
  );

  const recentSessions = useMemo(() => {
    const filtered =
      activeCourseId !== ALL_COURSES_ID &&
      activeCourseId !== UNASSIGNED_COURSE_ID
        ? sessionsRaw.filter(
            (s) =>
              s.courseId === activeCourseId ||
              s.topicIds.some((tid) => topicIdSet.has(tid))
          )
        : sessionsRaw;
    return [...filtered].sort((a, b) => b.startedAt - a.startedAt).slice(0, 6);
  }, [sessionsRaw, activeCourseId, topicIdSet]);

  const effectiveExamDate = useMemo(
    () =>
      resolveEffectiveExamDate(
        activeCourseId,
        courses,
        userStats?.examDate,
        mounted ? getTodayIsoDate() : undefined
      ),
    [activeCourseId, courses, userStats?.examDate, mounted]
  );

  const daysUntilExam = mounted ? getDaysUntilExam(effectiveExamDate) : null;
  const weakestTopic = useMemo(() => {
    if (topics.length === 0) return null;
    const sorted = [...topics].sort((a, b) => a.masteryScore - b.masteryScore);
    const first = sorted[0];
    return {
      id: first.id,
      title: first.title,
      masteryScore: first.masteryScore,
    };
  }, [topics]);
  const srsRescueQueue = useMemo(
    () => buildSrsRescueQueue(questions, attempts, mistakes, topics, 10),
    [questions, attempts, mistakes, topics]
  );

  const handleExamDateChange = (nextDate: string) => {
    if (selectedCourse) {
      void updateCourse(selectedCourse.id, { examDate: nextDate });
      return;
    }
    void setExamDateInStats(nextDate);
  };

  const questionCountByTopic = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const q of questions) {
      if (q.topicId) {
        counts[q.topicId] = (counts[q.topicId] ?? 0) + 1;
      }
    }
    return counts;
  }, [questions]);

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
    <div className="space-y-5">
      {/* Global Course Switcher & Per-Course Exam Dates */}
      <CourseSwitcherBar />

      {/* Tactile Pop Hero Banner */}
      <section className="rounded-3xl border-2 border-[#18181B] bg-[#EFF6FF] p-5 shadow-tactile-lg sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-stretch lg:justify-between lg:gap-6">
          <div className="flex min-w-0 flex-1 flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full border-2 border-[#18181B] bg-[#FFBE0B] px-3 py-0.5 text-xs font-black text-[#18181B]">
                  <Zap className="h-3.5 w-3.5" />
                  <span>ExamForge Arena</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#18181B] bg-white px-2.5 py-0.5 font-mono text-xs font-black text-[#EA580C]">
                  <Flame className="h-3.5 w-3.5 fill-current" />
                  Chuỗi {userStats?.currentDailyStreak ?? 1} ngày
                </span>
                {selectedCourse ? (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#18181B] px-2.5 py-0.5 text-xs font-black text-white"
                    style={{ backgroundColor: selectedCourse.color }}
                  >
                    {selectedCourse.name}
                  </span>
                ) : null}
              </div>
              <h1 className="text-2xl font-black tracking-tight text-[#18181B] sm:text-3xl">
                Trung Tâm Chỉ Huy Ôn Thi Cuối Kì
              </h1>
              <p className="max-w-xl text-sm font-medium leading-relaxed text-[#3F3F46]">
                Theo dõi chương yếu, lật Flashcard công thức, luyện 60s Blitz,
                thi thử chấm thang 10 và Đấu Trùm Cuối Kì theo từng môn học.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/arena?mode=blitz"
                data-testid="launch-blitz-btn"
                title="60s · 5–6 câu Gốc → Công thức → Giới hạn → Bẫy mở khóa Bản đồ Bản chất"
                className="inline-flex w-full items-center justify-between gap-2.5 rounded-2xl border-2 border-[#18181B] bg-[#10B981] px-4 py-2.5 text-xs font-black text-[#18181B] shadow-tactile transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none sm:w-auto"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Zap className="h-4 w-4 fill-current text-[#FFBE0B]" />
                  Chơi Nhanh 60 Giây
                </span>
                <span
                  data-testid="blitz-high-score"
                  className="rounded-lg border border-[#18181B] bg-white px-2 py-0.5 font-mono text-[11px] font-black text-[#18181B]"
                >
                  Kỷ lục: {userStats?.blitzHighScore ?? 0}
                </span>
              </Link>
              <Link
                href="/flashcards"
                data-testid="launch-flashcards-btn"
                className="inline-flex min-w-[130px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-2xl border-2 border-[#18181B] bg-[#EDE9FE] px-4 py-2.5 text-xs font-black text-[#5B21B6] shadow-tactile transition hover:brightness-95 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none sm:flex-none"
              >
                <Sparkles className="h-4 w-4" />
                Flashcard 3D
              </Link>
              <Link
                href="/mock-exam"
                data-testid="launch-mock-exam-btn"
                className="inline-flex min-w-[130px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-2xl border-2 border-[#18181B] bg-white px-4 py-2.5 text-xs font-black text-[#18181B] shadow-tactile transition hover:bg-[#FEF3C7] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none sm:flex-none"
              >
                <ClipboardCheck className="h-4 w-4 text-[#2563EB]" />
                Thi Thử
              </Link>
              <Link
                href="/lobby"
                className="inline-flex min-w-[130px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-2xl border-2 border-[#18181B] bg-[#2563EB] px-4 py-2.5 text-xs font-black text-white shadow-tactile transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none sm:flex-none"
              >
                <Swords className="h-4 w-4" />
                Vào Sảnh Đấu
              </Link>
              <Link
                href="/boss"
                className="inline-flex min-w-[130px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-2xl border-2 border-[#18181B] bg-[#F43F5E] px-4 py-2.5 text-xs font-black text-white shadow-tactile transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none sm:flex-none"
              >
                <Skull className="h-4 w-4" />
                Đấu Trùm
              </Link>
            </div>
          </div>

          <DashboardPetWidget
            userStats={userStats}
            courseName={selectedCourse?.name}
            weakestTopic={weakestTopic}
            activeMistakeCount={activeMistakes.length}
            daysUntilExam={daysUntilExam}
          />
        </div>
      </section>

      {/* Live Stats Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-2xl border-2 border-[#18181B] bg-white p-3.5 shadow-tactile-sm">
          <div className="flex items-center justify-between text-xs font-bold text-[#52525B]">
            <span>Tài liệu</span>
            <BookOpen className="h-4 w-4 text-[#2563EB]" />
          </div>
          <p
            data-testid="stat-documents"
            className="mt-1.5 font-mono text-2xl font-black text-[#18181B]"
          >
            {documents.length}
          </p>
        </div>

        <div className="rounded-2xl border-2 border-[#18181B] bg-white p-3.5 shadow-tactile-sm">
          <div className="flex items-center justify-between text-xs font-bold text-[#52525B]">
            <span>Chương mục</span>
            <Layers className="h-4 w-4 text-[#7C3AED]" />
          </div>
          <p
            data-testid="stat-topics"
            className="mt-1.5 font-mono text-2xl font-black text-[#18181B]"
          >
            {topics.length}
          </p>
        </div>

        <div className="rounded-2xl border-2 border-[#18181B] bg-white p-3.5 shadow-tactile-sm">
          <div className="flex items-center justify-between text-xs font-bold text-[#52525B]">
            <span>Ngân hàng câu</span>
            <Database className="h-4 w-4 text-[#059669]" />
          </div>
          <p
            data-testid="stat-questions"
            className="mt-1.5 font-mono text-2xl font-black text-[#18181B]"
          >
            {questions.length}
          </p>
        </div>

        <div className="rounded-2xl border-2 border-[#18181B] bg-white p-3.5 shadow-tactile-sm">
          <div className="flex items-center justify-between text-xs font-bold text-[#52525B]">
            <span>Lượt giải</span>
            <CheckCircle2 className="h-4 w-4 text-[#2563EB]" />
          </div>
          <p
            data-testid="stat-attempts"
            className="mt-1.5 font-mono text-2xl font-black text-[#18181B]"
          >
            {attempts.length}
          </p>
        </div>

        <div className="rounded-2xl border-2 border-[#18181B] bg-white p-3.5 shadow-tactile-sm">
          <div className="flex items-center justify-between text-xs font-bold text-[#52525B]">
            <span>Điểm mù</span>
            <ShieldAlert className="h-4 w-4 text-[#F43F5E]" />
          </div>
          <p
            data-testid="stat-mistakes"
            className="mt-1.5 font-mono text-2xl font-black text-[#E11D48]"
          >
            {activeMistakes.length}
          </p>
        </div>

        <div className="rounded-2xl border-2 border-[#18181B] bg-[#FEF9C3] p-3.5 shadow-tactile-sm">
          <div className="flex items-center justify-between text-xs font-bold text-[#854D0E]">
            <span>XP / Boss hạ</span>
            <Flame className="h-4 w-4 fill-current text-[#EA580C]" />
          </div>
          <p
            data-testid="stat-xp"
            className="mt-1.5 font-mono text-2xl font-black text-[#18181B]"
          >
            {(userStats?.totalXp ?? 0).toLocaleString('vi-VN')}
            <span className="ml-1.5 text-xs font-bold text-[#854D0E]">
              ({userStats?.bossesDefeated ?? 0}💀)
            </span>
          </p>
        </div>
      </section>

      {/* Mastery Heatmap & Exam Readiness */}
      <MasteryHeatmap
        topics={topics}
        activeMistakesCount={activeMistakes.length}
        questionCountByTopic={questionCountByTopic}
      />

      {/* Exam Countdown & SRS Rescue Mode */}
      <section className="rounded-3xl border-2 border-[#18181B] bg-[#FEF9C3] p-5 shadow-tactile">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#FFBE0B] text-[#18181B] shadow-tactile-sm">
              <CalendarClock className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-black text-[#18181B]">
                  {selectedCourse
                    ? `Lịch Thi Môn ${selectedCourse.name} & Cứu Nguy SRS`
                    : 'Đếm Ngược Ngày Thi & Cứu Nguy Sát Giờ Thi (SRS)'}
                </h2>
                {daysUntilExam !== null ? (
                  <span
                    data-testid="exam-countdown-badge"
                    className={`rounded-full border-2 border-[#18181B] px-2.5 py-0.5 font-mono text-xs font-black ${
                      daysUntilExam <= 3
                        ? 'bg-[#F43F5E] text-white'
                        : 'bg-white text-[#18181B]'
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
              <p className="mt-1 text-xs font-medium text-[#3F3F46]">
                Tự động gom câu đến hạn SRS, câu từng sai nhiều lần và câu trả
                lời đúng nhưng quá chậm (&gt;18s) để ôn gấp trước giờ G.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-2 rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs font-bold text-[#18181B]">
              <span>{selectedCourse ? 'Ngày thi môn:' : 'Ngày thi:'}</span>
              <input
                type="date"
                value={effectiveExamDate ?? ''}
                onChange={(e) => handleExamDateChange(e.target.value)}
                aria-label="Chọn ngày thi cuối kì"
                data-testid="exam-date-input"
                className="bg-transparent font-mono text-xs font-black text-[#18181B] focus:outline-none"
              />
            </label>

            <button
              type="button"
              disabled={srsRescueQueue.length === 0}
              onClick={handleLaunchExamRescue}
              data-testid="srs-rescue-btn"
              className="inline-flex items-center gap-2 rounded-xl border-2 border-[#18181B] bg-[#10B981] px-4 py-2.5 text-xs font-black text-[#18181B] shadow-tactile-sm transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-50"
            >
              <Zap className="h-4 w-4" />
              Cứu nguy sát ngày thi ({srsRescueQueue.length} câu)
            </button>

            <Link
              href="/cheatsheet"
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-white px-3.5 py-2.5 text-xs font-black text-[#18181B] shadow-tactile-sm transition hover:bg-[#FFFDF7] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
            >
              <FileText className="h-4 w-4 text-[#059669]" />
              Tờ Tóm Tắt A4
            </Link>
          </div>
        </div>
      </section>

      {/* Quick Actions + Recent Study Sessions */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Recent Sessions */}
        <div className="rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile lg:col-span-7">
          <h2 className="mb-3 text-base font-black text-[#18181B]">
            Nhật Ký Các Trận Đấu Gần Đây
          </h2>

          {recentSessions.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#D4D4D8] bg-[#FFFDF7] p-6 text-center text-xs font-medium text-[#52525B]">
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
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg border border-[#18181B] bg-[#EFF6FF] px-2 py-0.5 font-black text-[#1D4ED8]">
                        {MODE_LABEL[s.mode]}
                      </span>
                      <span className="font-mono font-bold text-[#18181B]">
                        {s.scoreOutOf10 !== undefined
                          ? `${s.scoreOutOf10.toFixed(1)}/10 (${s.letterGrade ?? ''})`
                          : `${s.correctCount}/${s.totalQuestions} đúng (${acc}%)`}
                      </span>
                      {s.bossDefeated ? (
                        <span className="rounded-lg border border-[#18181B] bg-[#D1FAE5] px-1.5 py-0.5 text-[10px] font-black text-[#065F46]">
                          Hạ Boss
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[#52525B]">
                      <span className="font-bold">Combo {s.maxCombo}</span>
                      <span className="font-black text-[#D97706]">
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
        <div className="space-y-3 rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile lg:col-span-5">
          <h2 className="text-base font-black text-[#18181B]">
            Công Cụ &amp; Sao Lưu Cục Bộ
          </h2>
          <div className="grid grid-cols-1 gap-2.5">
            <Link
              href="/library"
              className="flex items-center justify-between rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] px-4 py-3 text-xs font-extrabold text-[#18181B] shadow-tactile-sm transition hover:bg-[#EFF6FF] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
            >
              <span className="inline-flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[#2563EB]" />
                Nạp giáo trình PDF / Ảnh mới
              </span>
              <span className="font-black text-[#2563EB]">→</span>
            </Link>

            <Link
              href="/vault"
              className="flex items-center justify-between rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] px-4 py-3 text-xs font-extrabold text-[#18181B] shadow-tactile-sm transition hover:bg-[#FFF1F3] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
            >
              <span className="inline-flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[#F43F5E]" />
                Kho Lỗi Sai &amp; Sửa câu hỏi ({activeMistakes.length} điểm mù)
              </span>
              <span className="font-black text-[#F43F5E]">→</span>
            </Link>

            <button
              type="button"
              onClick={() => openSettingsModal('api')}
              className="flex items-center justify-between rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] px-4 py-3 text-xs font-extrabold text-[#18181B] shadow-tactile-sm transition hover:bg-[#FEF9C3] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
            >
              <span className="inline-flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#D97706]" />
                {hasApiKey ? 'Quản lý Gemini API Key' : 'Nhập Gemini API Key (BYOK)'}
              </span>
              <span className="font-black text-[#D97706]">Mở</span>
            </button>

            <button
              type="button"
              onClick={() => openSettingsModal('backup')}
              className="flex items-center justify-between rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] px-4 py-3 text-xs font-extrabold text-[#18181B] shadow-tactile-sm transition hover:bg-[#ECFDF5] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
            >
              <span className="inline-flex items-center gap-2">
                <FileJson className="h-4 w-4 text-[#059669]" />
                Export / Import toàn bộ dữ liệu (.json)
              </span>
              <span className="font-black text-[#059669]">Mở</span>
            </button>

            <button
              type="button"
              onClick={() => openSettingsModal('diagnostics')}
              data-testid="open-diagnostics-modal-btn"
              className="flex items-center justify-between rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] px-4 py-3 text-xs font-extrabold text-[#18181B] shadow-tactile-sm transition hover:bg-[#F4F4F5] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
            >
              <span className="inline-flex items-center gap-2">
                <Wrench className="h-4 w-4 text-[#52525B]" />
                Kiểm định KaTeX &amp; Web Audio Lab
              </span>
              <span className="font-black text-[#52525B]">Mở</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

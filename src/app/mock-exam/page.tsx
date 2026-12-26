'use client';

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  Flame,
  Pencil,
  RotateCcw,
  Send,
  ShieldAlert,
  Swords,
  XCircle,
} from 'lucide-react';
import { db } from '@/lib/db/dexie';
import { useSafeLiveQuery } from '@/lib/db/hooks';
import { AcademicMarkdown } from '@/components/academic/AcademicMarkdown';
import { DocumentChapterPicker } from '@/components/lobby/DocumentChapterPicker';
import { CourseSwitcherBar } from '@/components/courses/CourseSwitcherBar';
import { useArena } from '@/components/providers/ArenaProvider';
import { SessionCelebrationBanner } from '@/components/feedback/SessionCelebrationBanner';
import { useStudyFeedbackActions } from '@/components/feedback/StudyFeedbackContext';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { soundEngine } from '@/lib/audio/soundEngine';
import {
  ALL_COURSES_ID,
  filterScopeByCourse,
  getActiveCourses,
  UNASSIGNED_COURSE_ID,
} from '@/lib/engine/courseManager';
import {
  interleaveQuestionsByType,
  matchesSelectedTopic,
} from '@/lib/engine/deckBuilder';
import { saveArenaLaunchConfig } from '@/lib/engine/sessionConfig';
import {
  gradeMockExamSubmission,
  isMockQuestionAnswered,
  MOCK_EXAM_PRESETS,
  type MockExamGradeReport,
  type MockExamUserAnswer,
  persistMockExamResult,
} from '@/lib/engine/mockExamEngine';
import type { OptionId, QuestionRecord } from '@/types/arena';

const VictoryPetShowcase = dynamic(
  () =>
    import('@/components/pets/VictoryPetShowcase').then(
      (m) => m.VictoryPetShowcase
    ),
  { ssr: false }
);

const InlineQuestionEditor = dynamic(
  () =>
    import('@/components/academic/InlineQuestionEditor').then(
      (m) => m.InlineQuestionEditor
    ),
  { ssr: false }
);

const PdfSourceDrawer = dynamic(
  () =>
    import('@/components/academic/PdfSourceDrawer').then(
      (m) => m.PdfSourceDrawer
    ),
  { ssr: false }
);

function formatCountdown(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function MockExamContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { activeCourseId } = useArena();
  const { triggerCorrectFeedback } = useStudyFeedbackActions();

  const userStats = useSafeLiveQuery(
    () => db.userStats.get('singleton'),
    [],
    undefined
  );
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
  const allQuestionsRaw = useSafeLiveQuery(() => db.questions.toArray(), [], []);
  const allQuestions = useMemo(
    () => allQuestionsRaw.filter((q) => !q.parentQuestionId),
    [allQuestionsRaw]
  );

  const courses = useMemo(() => getActiveCourses(userStats), [userStats]);
  const scoped = useMemo(
    () =>
      filterScopeByCourse({
        activeCourseId,
        courses,
        documents: allDocuments,
        topics: allTopics,
        questions: allQuestions,
        mistakes: [],
      }),
    [activeCourseId, courses, allDocuments, allTopics, allQuestions]
  );

  const documents = scoped.documents;
  const topics = scoped.topics;
  const questions = scoped.questions;
  const validTopicIds = useMemo(
    () => new Set(topics.map((t) => t.id)),
    [topics]
  );
  const topicMap = useMemo(
    () => new Map(allTopics.map((t) => [t.id, t.title])),
    [allTopics]
  );

  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([]);
  const [initializedFromQuery, setInitializedFromQuery] = useState(false);
  const [targetQuestionCount, setTargetQuestionCount] = useState(15);
  const [durationMinutes, setDurationMinutes] = useState(20);

  const [phase, setPhase] = useState<'setup' | 'exam' | 'result'>('setup');
  const [examQuestionIds, setExamQuestionIds] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answersMap, setAnswersMap] = useState<
    Record<string, MockExamUserAnswer>
  >({});
  const [secondsLeft, setSecondsLeft] = useState(20 * 60);
  const [examStartedAt, setExamStartedAt] = useState(0);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [gradeReport, setGradeReport] = useState<MockExamGradeReport | null>(
    null
  );
  const [earnedXp, setEarnedXp] = useState(0);
  const [earnedPetBonusXp, setEarnedPetBonusXp] = useState(0);
  const [earnedBond, setEarnedBond] = useState(0);
  const [earnedBondLevelUp, setEarnedBondLevelUp] = useState<string | null>(
    null
  );
  const [elapsedMs, setElapsedMs] = useState(0);

  const [editingQuestion, setEditingQuestion] = useState<QuestionRecord | null>(
    null
  );
  const [sourcePreview, setSourcePreview] = useState<QuestionRecord | null>(
    null
  );

  const submittedRef = useRef(false);
  const timeoutHandledRef = useRef(false);
  const prevCourseRef = useRef(activeCourseId);

  useEscapeKey(confirmSubmitOpen && !isSubmitting, () =>
    setConfirmSubmitOpen(false)
  );

  useEffect(() => {
    if (prevCourseRef.current !== activeCourseId) {
      prevCourseRef.current = activeCourseId;
      setSelectedTopicIds((prev) => prev.filter((id) => validTopicIds.has(id)));
    }
  }, [activeCourseId, validTopicIds]);

  useEffect(() => {
    if (initializedFromQuery || topics.length === 0) return;
    const param = searchParams.get('topics');
    if (param) {
      const requested = param
        .split(',')
        .map((s) => s.trim())
        .filter((id) => topics.some((t) => t.id === id));
      setSelectedTopicIds(requested);
    }
    setInitializedFromQuery(true);
  }, [topics, searchParams, initializedFromQuery]);

  const matchedPool = useMemo(() => {
    const base =
      selectedTopicIds.length > 0
        ? questions.filter((q) =>
            matchesSelectedTopic(q, selectedTopicIds, validTopicIds)
          )
        : questions;
    return interleaveQuestionsByType(base);
  }, [questions, selectedTopicIds, validTopicIds]);

  const examQuestions = useMemo(() => {
    const byId = new Map(allQuestions.map((q) => [q.id, q]));
    return examQuestionIds
      .map((id) => byId.get(id))
      .filter((q): q is QuestionRecord => Boolean(q));
  }, [examQuestionIds, allQuestions]);

  const currentQuestion = examQuestions[currentIndex] ?? null;

  const answeredCount = useMemo(
    () =>
      examQuestions.filter((q) =>
        isMockQuestionAnswered(q, answersMap[q.id])
      ).length,
    [examQuestions, answersMap]
  );

  const submitExam = useCallback(async () => {
    if (submittedRef.current || examQuestions.length === 0) return;
    submittedRef.current = true;
    setIsSubmitting(true);
    setConfirmSubmitOpen(false);

    try {
      const report = gradeMockExamSubmission(examQuestions, answersMap);
      const duration = Math.max(1000, Date.now() - examStartedAt);
      setGradeReport(report);
      setElapsedMs(duration);
      setPhase('result');
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }

      if (report.gpa.isHonors) {
        soundEngine.playNewRecord();
      } else if (report.scoreOutOf10 >= 5.0) {
        soundEngine.playCorrect(2);
      } else {
        soundEngine.playWrong();
      }

      const topicSet = Array.from(
        new Set(examQuestions.map((q) => q.topicId).filter(Boolean))
      );
      const res = await persistMockExamResult({
        report,
        topicIds: topicSet,
        courseId:
          activeCourseId !== ALL_COURSES_ID &&
          activeCourseId !== UNASSIGNED_COURSE_ID
            ? activeCourseId
            : undefined,
        durationMs: duration,
        startedAt: examStartedAt,
      });
      setEarnedXp(res.totalXpEarned);
      setEarnedPetBonusXp(res.totalPetBonusXp);
      setEarnedBond(res.totalBondEarned);
      setEarnedBondLevelUp(res.bondLeveledUpTo);
      if (res.totalXpEarned > 0) {
        triggerCorrectFeedback(res.totalXpEarned);
      }
    } finally {
      setIsSubmitting(false);
    }
  }, [
    examQuestions,
    answersMap,
    examStartedAt,
    activeCourseId,
    triggerCorrectFeedback,
  ]);

  const hasRemainingSeconds = secondsLeft > 0;

  useEffect(() => {
    if (phase !== 'exam' || !hasRemainingSeconds) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [phase, hasRemainingSeconds]);

  useEffect(() => {
    if (
      phase !== 'exam' ||
      secondsLeft !== 0 ||
      timeoutHandledRef.current
    ) {
      return;
    }
    timeoutHandledRef.current = true;
    void submitExam();
  }, [phase, secondsLeft, submitExam]);

  const startMockExam = () => {
    if (matchedPool.length === 0) return;
    soundEngine.playPowerUp();
    const count = Math.min(Math.max(1, targetQuestionCount), matchedPool.length);
    const picked = matchedPool.slice(0, count);
    submittedRef.current = false;
    timeoutHandledRef.current = false;
    setExamQuestionIds(picked.map((q) => q.id));
    setCurrentIndex(0);
    setAnswersMap({});
    setSecondsLeft(Math.max(1, durationMinutes) * 60);
    setExamStartedAt(Date.now());
    setGradeReport(null);
    setEarnedXp(0);
    setEarnedPetBonusXp(0);
    setEarnedBond(0);
    setEarnedBondLevelUp(null);
    setConfirmSubmitOpen(false);
    setPhase('exam');
  };

  const handleToggleOption = useCallback(
    (question: QuestionRecord, optId: OptionId) => {
      soundEngine.playClick();
      setAnswersMap((prev) => {
        const current = prev[question.id] ?? {
          selectedOptionIds: [],
          shortAnswerText: '',
        };
        if (
          question.type === 'single_choice' ||
          question.type === 'spot_the_error'
        ) {
          return {
            ...prev,
            [question.id]: { ...current, selectedOptionIds: [optId] },
          };
        }
        const nextIds = current.selectedOptionIds.includes(optId)
          ? current.selectedOptionIds.filter((x) => x !== optId)
          : [...current.selectedOptionIds, optId];
        return {
          ...prev,
          [question.id]: { ...current, selectedOptionIds: nextIds },
        };
      });
    },
    []
  );

  useEffect(() => {
    if (phase !== 'exam' || !currentQuestion || confirmSubmitOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Enter') {
        e.preventDefault();
        soundEngine.playClick();
        if (currentIndex + 1 < examQuestions.length) {
          setCurrentIndex((i) => Math.min(examQuestions.length - 1, i + 1));
        } else {
          setConfirmSubmitOpen(true);
        }
        return;
      }

      if (inInput) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        soundEngine.playClick();
        setCurrentIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        soundEngine.playClick();
        if (currentIndex + 1 < examQuestions.length) {
          setCurrentIndex((i) => Math.min(examQuestions.length - 1, i + 1));
        }
      } else if (currentQuestion.type !== 'short_answer') {
        const keyMap: Record<string, OptionId> = {
          '1': 'A',
          A: 'A',
          '2': 'B',
          B: 'B',
          '3': 'C',
          C: 'C',
          '4': 'D',
          D: 'D',
        };
        const mapped = keyMap[e.key.toUpperCase()];
        if (mapped && currentQuestion.options.some((o) => o.id === mapped)) {
          e.preventDefault();
          handleToggleOption(currentQuestion, mapped);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    currentQuestion,
    confirmSubmitOpen,
    currentIndex,
    examQuestions.length,
    handleToggleOption,
  ]);

  const handleShortTextChange = (questionId: string, val: string) => {
    setAnswersMap((prev) => {
      const current = prev[questionId] ?? {
        selectedOptionIds: [],
        shortAnswerText: '',
      };
      return {
        ...prev,
        [questionId]: { ...current, shortAnswerText: val },
      };
    });
  };

  const handleLaunchRedemptionWrong = () => {
    if (!gradeReport || gradeReport.wrongItems.length === 0) return;
    soundEngine.playPowerUp();
    saveArenaLaunchConfig({
      mode: 'redemption',
      pace: 'deep_reflection',
      secondsPerQuestion: 60,
      topicIds: topics.map((t) => t.id),
      difficulties: [1, 2, 3],
      questionTypes: [
        'single_choice',
        'multi_choice',
        'short_answer',
        'spot_the_error',
      ],
      feynmanOnly: false,
      questionIds: gradeReport.wrongItems.map((i) => i.question.id),
      createdAt: Date.now(),
    });
    router.push('/arena?mode=redemption');
  };

  return (
    <div className="space-y-5">
      {phase === 'setup' ? (
        <>
          <CourseSwitcherBar compact />

          <section className="rounded-3xl border-2 border-[#18181B] bg-[#EFF6FF] p-5 shadow-tactile">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#2563EB] text-white shadow-tactile-sm">
                <ClipboardCheck className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-black text-[#18181B] sm:text-2xl">
                  Thi Thử Cuối Kì (Mock Exam)
                </h1>
                <p className="text-xs font-medium text-[#3F3F46] sm:text-sm">
                  Làm một mạch không hiện đáp án giữa chừng, đồng hồ đếm ngược
                  tổng, nộp bài 1 lần để nhận{' '}
                  <strong>điểm hệ 10 &amp; điểm chữ GPA</strong> kèm chữa từng
                  câu sai.
                </p>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <section className="rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile lg:col-span-7">
              <DocumentChapterPicker
                documents={documents}
                topics={topics}
                questions={questions}
                selectedTopicIds={selectedTopicIds}
                onChangeSelected={setSelectedTopicIds}
                hideEmptyDocs
              />
            </section>

            <section className="flex flex-col justify-between space-y-5 rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile lg:col-span-5">
              <div className="space-y-4">
                <h2 className="text-sm font-black text-[#18181B]">
                  2. Cấu Hình Thời Gian &amp; Số Câu
                </h2>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1">
                  {MOCK_EXAM_PRESETS.map((preset) => {
                    const active =
                      targetQuestionCount === preset.questionCount &&
                      durationMinutes === preset.minutes;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setTargetQuestionCount(preset.questionCount);
                          setDurationMinutes(preset.minutes);
                        }}
                        className={`flex items-center justify-between rounded-2xl border-2 px-3.5 py-2.5 text-xs font-black transition ${
                          active
                            ? 'border-[#18181B] bg-[#EFF6FF] text-[#1D4ED8] shadow-tactile-sm'
                            : 'border-[#D4D4D8] bg-[#FFFDF7] text-[#18181B] hover:border-[#18181B]'
                        }`}
                      >
                        <span>{preset.label}</span>
                        <Clock className="h-3.5 w-3.5" />
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#52525B]">
                      Số câu hỏi
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={targetQuestionCount}
                      onChange={(e) =>
                        setTargetQuestionCount(
                          Math.max(1, Math.min(100, Number(e.target.value) || 1))
                        )
                      }
                      className="w-full rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] px-3 py-2 font-mono text-xs font-black text-[#18181B]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#52525B]">
                      Thời gian (phút)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={180}
                      value={durationMinutes}
                      onChange={(e) =>
                        setDurationMinutes(
                          Math.max(1, Math.min(180, Number(e.target.value) || 1))
                        )
                      }
                      className="w-full rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] px-3 py-2 font-mono text-xs font-black text-[#18181B]"
                    />
                  </div>
                </div>

                <div className="rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-3.5 text-xs">
                  <div className="flex items-center justify-between font-bold text-[#52525B]">
                    <span>Kho câu khớp phạm vi đang chọn:</span>
                    <span
                      data-testid="mock-matched-count"
                      className="font-mono text-base font-black text-[#2563EB]"
                    >
                      {matchedPool.length} câu
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-medium text-[#52525B]">
                    Sẽ lấy tối đa{' '}
                    <strong>
                      {Math.min(targetQuestionCount, matchedPool.length)} câu
                    </strong>{' '}
                    và tính điểm thang 10 ngay sau khi nộp bài.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={matchedPool.length === 0}
                onClick={startMockExam}
                data-testid="start-mock-exam-btn"
                className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#10B981] px-4 py-3 text-sm font-black text-[#18181B] shadow-tactile transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-50"
              >
                <ClipboardCheck className="h-4 w-4" />
                Bắt Đầu Làm Bài Thi (
                {Math.min(targetQuestionCount, matchedPool.length)} câu)
              </button>
            </section>
          </div>
        </>
      ) : null}

      {phase === 'exam' && currentQuestion ? (
        <div className="mx-auto max-w-3xl space-y-4">
          {/* Minimalist Exam HUD */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#18181B] bg-white px-4 py-3 shadow-tactile-sm">
            <div className="flex items-center gap-2 font-mono text-xs font-black">
              <span className="rounded-lg border border-[#18181B] bg-[#EFF6FF] px-2.5 py-1 text-[#1D4ED8]">
                Câu {currentIndex + 1} / {examQuestions.length}
              </span>
              <span className="text-[#52525B]">
                Đã làm {answeredCount}/{examQuestions.length}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span
                data-testid="mock-timer"
                className={`inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] px-3 py-1 font-mono text-sm font-black ${
                  secondsLeft <= 120
                    ? 'bg-[#F43F5E] text-white'
                    : 'bg-[#FEF9C3] text-[#854D0E]'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {formatCountdown(secondsLeft)}
              </span>

              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(true)}
                data-testid="mock-open-submit-btn"
                className="rounded-xl border-2 border-[#18181B] bg-[#2563EB] px-3.5 py-1.5 text-xs font-black text-white shadow-tactile-sm"
              >
                Nộp bài
              </button>
            </div>
          </div>

          {/* Question Card (No immediate feedback) */}
          <article className="space-y-4 rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full border border-[#18181B] bg-[#FFFDF7] px-2.5 py-0.5 text-[11px] font-black text-[#18181B]">
                {topicMap.get(currentQuestion.topicId) ?? 'Câu hỏi tổng hợp'}
              </span>
              <span className="font-mono text-[11px] font-bold text-[#52525B]">
                Mức {currentQuestion.difficulty} ·{' '}
                {currentQuestion.type === 'multi_choice'
                  ? 'Chọn nhiều đáp án'
                  : currentQuestion.type === 'short_answer'
                    ? 'Điền kết quả'
                    : currentQuestion.type === 'spot_the_error'
                      ? 'Tìm bước sai'
                      : 'Chọn 1 đáp án'}
              </span>
            </div>

            <div className="text-sm sm:text-base">
              <AcademicMarkdown
                content={currentQuestion.stemLatex}
                showWarningBadge={false}
              />
            </div>

            {currentQuestion.type === 'short_answer' ? (
              <div className="space-y-2 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4">
                <label className="block text-xs font-black text-[#18181B]">
                  Nhập kết quả số / biểu thức của bạn:
                </label>
                <input
                  type="text"
                  value={answersMap[currentQuestion.id]?.shortAnswerText ?? ''}
                  onChange={(e) =>
                    handleShortTextChange(currentQuestion.id, e.target.value)
                  }
                  placeholder="VD: 220, 3pi/2, 4.5..."
                  className="w-full rounded-xl border-2 border-[#18181B] bg-white px-3.5 py-2.5 font-mono text-sm font-bold text-[#18181B] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            ) : (
              <div
                className={`grid gap-3 ${
                  currentQuestion.type === 'spot_the_error'
                    ? 'grid-cols-1'
                    : 'grid-cols-1 md:grid-cols-2'
                }`}
              >
                {currentQuestion.options.map((opt) => {
                  const chosenIds =
                    answersMap[currentQuestion.id]?.selectedOptionIds ?? [];
                  const isSelected = chosenIds.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleToggleOption(currentQuestion, opt.id)}
                      className={`flex min-h-[58px] w-full items-start gap-3 rounded-2xl border-2 p-3.5 text-left transition ${
                        isSelected
                          ? 'border-[#18181B] bg-[#DBEAFE] ring-2 ring-[#2563EB] shadow-tactile-sm'
                          : 'border-[#18181B] bg-[#FFFDF7] hover:bg-[#EFF6FF]'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-[#18181B] font-mono text-xs font-black ${
                          isSelected
                            ? 'bg-[#2563EB] text-white'
                            : 'bg-white text-[#18181B]'
                        }`}
                      >
                        {opt.id}
                      </span>
                      <div className="min-w-0 flex-1 text-sm font-semibold text-[#18181B]">
                        <AcademicMarkdown
                          content={opt.contentLatex}
                          showWarningBadge={false}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </article>

          {/* Sequential Navigation */}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => {
                soundEngine.playClick();
                setCurrentIndex((i) => Math.max(0, i - 1));
              }}
              className="inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border-2 border-[#18181B] bg-white px-4 py-2.5 text-xs font-black text-[#18181B] shadow-tactile-sm disabled:opacity-40"
            >
              <ArrowLeft className="h-4 w-4" />
              Câu trước
            </button>

            {currentIndex + 1 < examQuestions.length ? (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setCurrentIndex((i) =>
                    Math.min(examQuestions.length - 1, i + 1)
                  );
                }}
                className="inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border-2 border-[#18181B] bg-[#2563EB] px-5 py-2.5 text-xs font-black text-white shadow-tactile"
              >
                Câu tiếp theo
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(true)}
                className="inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border-2 border-[#18181B] bg-[#10B981] px-5 py-2.5 text-xs font-black text-[#18181B] shadow-tactile"
              >
                <Send className="h-4 w-4" />
                Nộp Bài Thi
              </button>
            )}
          </div>

          {confirmSubmitOpen ? (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/65 p-4 backdrop-blur-sm"
              role="dialog"
              aria-modal="true"
              aria-label="Xác nhận nộp bài thi thử"
            >
              <div className="w-full max-w-md space-y-4 rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-2xl">
                <h3 className="text-base font-black text-[#18181B]">
                  Xác nhận nộp bài thi thử?
                </h3>
                <p className="text-xs font-medium text-[#3F3F46]">
                  Bạn đã trả lời{' '}
                  <strong>
                    {answeredCount}/{examQuestions.length}
                  </strong>{' '}
                  câu.{' '}
                  {examQuestions.length - answeredCount > 0
                    ? `Còn ${examQuestions.length - answeredCount} câu chưa trả lời sẽ bị tính sai.`
                    : 'Tất cả câu hỏi đều đã được điền đáp án!'}
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setConfirmSubmitOpen(false)}
                    className="rounded-xl border-2 border-[#18181B] bg-white px-4 py-2 text-xs font-black text-[#18181B] disabled:opacity-50"
                  >
                    Làm tiếp
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void submitExam()}
                    data-testid="mock-confirm-submit-btn"
                    className="rounded-xl border-2 border-[#18181B] bg-[#10B981] px-4 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm disabled:opacity-50"
                  >
                    {isSubmitting ? 'Đang chấm...' : 'Chốt & Chấm Điểm'}
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {phase === 'result' && gradeReport ? (
        <div className="mx-auto max-w-3xl space-y-5">
          {/* Score Card */}
          <section
            data-testid="mock-exam-result"
            className="space-y-4 rounded-3xl border-2 border-[#18181B] bg-white p-6 shadow-tactile-lg"
          >
            <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
              <div className="space-y-1 text-center sm:text-left">
                <div className="text-xs font-black uppercase tracking-wide text-[#2563EB]">
                  Kết Quả Thi Thử Cuối Kì
                </div>
                <div className="flex items-baseline justify-center gap-3 sm:justify-start">
                  <span className="font-mono text-4xl font-black text-[#18181B]">
                    {gradeReport.scoreOutOf10.toFixed(1)}
                    <span className="text-lg text-[#52525B]">/10</span>
                  </span>
                  <span
                    className={`rounded-2xl border-2 px-3 py-1 font-mono text-xl font-black ${gradeReport.gpa.badgeClass}`}
                  >
                    {gradeReport.gpa.letter}
                  </span>
                </div>
                <p className="text-xs font-semibold text-[#3F3F46]">
                  {gradeReport.gpa.comment}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-2xl border-2 border-[#18181B] bg-[#ECFDF5] px-3 py-2">
                  <div className="text-[10px] font-bold text-[#065F46]">Đúng</div>
                  <div className="font-mono text-lg font-black text-[#059669]">
                    {gradeReport.correctCount}/{gradeReport.totalQuestions}
                  </div>
                </div>
                <div className="rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] px-3 py-2">
                  <div className="text-[10px] font-bold text-[#52525B]">Thời gian</div>
                  <div className="font-mono text-lg font-black text-[#18181B]">
                    {Math.max(1, Math.round(elapsedMs / 60000))}p
                  </div>
                </div>
                <div className="rounded-2xl border-2 border-[#18181B] bg-[#FEF9C3] px-3 py-2">
                  <div className="text-[10px] font-bold text-[#854D0E]">XP</div>
                  <div className="font-mono text-lg font-black text-[#EA580C]">
                    <Flame className="mr-0.5 inline h-3.5 w-3.5 fill-current" />+
                    {earnedXp}
                  </div>
                </div>
              </div>
            </div>

            <SessionCelebrationBanner
              xpEarned={earnedXp}
              isCalculatingXp={isSubmitting}
              celebrationKey={`mock-${examStartedAt}`}
              title={
                gradeReport.gpa.isHonors
                  ? 'Nộp bài thành công — Đạt mốc Khá/Giỏi!'
                  : 'Đã hoàn thành bài Thi Thử!'
              }
              subtitle={`Điểm ${gradeReport.scoreOutOf10.toFixed(1)}/10 (${gradeReport.gpa.letter}) · Đúng ${gradeReport.correctCount}/${gradeReport.totalQuestions} câu`}
            />

            {gradeReport.gpa.isHonors ? (
              <VictoryPetShowcase
                suppressConfetti
                bondEarned={earnedBond}
                bondLeveledUpTo={earnedBondLevelUp}
                bonusXpContributed={earnedPetBonusXp}
                contextHeadline={`Chinh phục Thi Thử ${gradeReport.scoreOutOf10.toFixed(1)}/10 (${gradeReport.gpa.letter})!`}
              />
            ) : null}

            <div className="flex flex-wrap gap-2.5 pt-1">
              {gradeReport.wrongItems.length > 0 ? (
                <button
                  type="button"
                  onClick={handleLaunchRedemptionWrong}
                  className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#F43F5E] px-4 py-2.5 text-xs font-black text-white shadow-tactile-sm"
                >
                  <ShieldAlert className="h-4 w-4" />
                  Phục thù {gradeReport.wrongItems.length} câu vừa sai
                </button>
              ) : null}
              <button
                type="button"
                onClick={startMockExam}
                className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#2563EB] px-4 py-2.5 text-xs font-black text-white shadow-tactile-sm"
              >
                <RotateCcw className="h-4 w-4" />
                Thi Đề Tương Tự
              </button>
              <button
                type="button"
                onClick={() => setPhase('setup')}
                className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] px-4 py-2.5 text-xs font-black text-[#18181B] shadow-tactile-sm"
              >
                Cấu hình đề khác
              </button>
            </div>
          </section>

          {/* Wrong Answers Review */}
          <section className="space-y-3 rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile">
            <h2 className="flex items-center gap-2 text-base font-black text-[#18181B]">
              {gradeReport.wrongItems.length === 0 ? (
                <>
                  <CheckCircle2 className="h-5 w-5 text-[#10B981]" />
                  Tuyệt đối 10/10 — Không có câu nào làm sai!
                </>
              ) : (
                <>
                  <XCircle className="h-5 w-5 text-[#F43F5E]" />
                  Chữa Chi Tiết {gradeReport.wrongItems.length} Câu Làm Sai / Bỏ
                  Trống
                </>
              )}
            </h2>

            {gradeReport.wrongItems.map((item, idx) => {
              const q = item.question;
              const yourChoice =
                q.type === 'short_answer'
                  ? item.userAnswer.shortAnswerText || '(Bỏ trống)'
                  : item.userAnswer.selectedOptionIds.join(', ') || '(Bỏ trống)';
              const correctText =
                q.type === 'short_answer'
                  ? q.shortAnswerSpec?.numericValue !== undefined
                    ? `${q.shortAnswerSpec.numericValue}${q.shortAnswerSpec.unit ? ` ${q.shortAnswerSpec.unit}` : ''}`
                    : q.shortAnswerSpec?.acceptedTexts.join(' / ') ?? ''
                  : q.correctOptionIds.join(', ');

              return (
                <div
                  key={q.id}
                  className="space-y-3 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-black">
                      <span className="rounded-lg border border-[#18181B] bg-[#FFE4E6] px-2 py-0.5 text-[#BE123C]">
                        Sai #{idx + 1}
                      </span>
                      <span className="rounded-lg border border-[#18181B] bg-white px-2 py-0.5 text-[#18181B]">
                        Bạn chọn: {yourChoice}
                      </span>
                      <span className="rounded-lg border border-[#18181B] bg-[#D1FAE5] px-2 py-0.5 text-[#065F46]">
                        Đáp án đúng: {correctText}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {q.sourcePage ? (
                        <button
                          type="button"
                          onClick={() => setSourcePreview(q)}
                          className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#EFF6FF] px-2.5 py-1 text-xs font-black text-[#1D4ED8]"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Trang {q.sourcePage}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setEditingQuestion(q)}
                        className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-white px-2.5 py-1 text-xs font-black text-[#18181B]"
                      >
                        <Pencil className="h-3.5 w-3.5 text-[#2563EB]" />
                        Sửa
                      </button>
                    </div>
                  </div>

                  <div className="text-sm">
                    <AcademicMarkdown content={q.stemLatex} />
                  </div>

                  <div className="rounded-xl border border-[#D4D4D8] bg-white p-3 text-xs">
                    <div className="mb-1 font-black text-[#059669]">
                      Lời giải bản chất:
                    </div>
                    <AcademicMarkdown content={q.stepByStepSolutionLatex} />
                  </div>
                </div>
              );
            })}

            <div className="pt-2 text-center">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs font-black text-[#2563EB] hover:underline"
              >
                <Swords className="h-3.5 w-3.5" />
                Quay về Dashboard
              </Link>
            </div>
          </section>

          {editingQuestion ? (
            <InlineQuestionEditor
              question={editingQuestion}
              isOpen={Boolean(editingQuestion)}
              onClose={() => setEditingQuestion(null)}
            />
          ) : null}

          {sourcePreview ? (
            <PdfSourceDrawer
              isOpen={Boolean(sourcePreview)}
              documentId={sourcePreview.documentId}
              topicId={sourcePreview.topicId}
              initialPage={sourcePreview.sourcePage ?? 1}
              sectionTitle={sourcePreview.sourceSection}
              onClose={() => setSourcePreview(null)}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default function MockExamPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-3xl border-2 border-[#18181B] bg-white p-8 text-center text-sm font-bold text-[#18181B]">
          Đang tải phòng Thi Thử Cuối Kì...
        </div>
      }
    >
      <MockExamContent />
    </Suspense>
  );
}

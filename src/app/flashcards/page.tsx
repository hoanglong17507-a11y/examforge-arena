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
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  Flame,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Swords,
  Trash2,
  X,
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
  buildFlashcardDeck,
  deleteCustomFlashcard,
  type FlashcardSourceFilter,
  recordFlashcardReview,
  saveCustomFlashcard,
  type StudyFlashcard,
} from '@/lib/engine/flashcardEngine';
import type { FlashcardRating } from '@/types/arena';

const SOURCE_FILTERS: Array<{ id: FlashcardSourceFilter; label: string }> = [
  { id: 'all', label: 'Tất cả thẻ' },
  { id: 'theory', label: 'Công thức & Lý thuyết' },
  { id: 'question', label: 'Từ Câu hỏi' },
  { id: 'custom', label: 'Thẻ tự tạo / AI' },
  { id: 'due', label: 'Đến hạn SRS' },
];

function FlashcardsContent() {
  const searchParams = useSearchParams();
  const { activeCourseId, setActiveCourseId, hasApiKey, openSettingsModal } =
    useArena();
  const { triggerCorrectFeedback, triggerWrongFeedback } =
    useStudyFeedbackActions();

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

  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([]);
  const [initializedFromQuery, setInitializedFromQuery] = useState(false);
  const [sourceFilter, setSourceFilter] =
    useState<FlashcardSourceFilter>('all');

  const [phase, setPhase] = useState<'setup' | 'study' | 'summary'>('setup');
  const [sessionQueue, setSessionQueue] = useState<StudyFlashcard[]>([]);
  const [cardIndex, setCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [knownCount, setKnownCount] = useState(0);
  const [forgottenCards, setForgottenCards] = useState<StudyFlashcard[]>([]);
  const [sessionXp, setSessionXp] = useState(0);
  const [mountedNow, setMountedNow] = useState(0);

  // Manual Card Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [manualTopicId, setManualTopicId] = useState('');
  const [manualFront, setManualFront] = useState('');
  const [manualBack, setManualBack] = useState('');
  const [manualTag, setManualTag] = useState('Công thức tủ');
  const [creatingCard, setCreatingCard] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // AI Flashcards generation
  const [showAiModal, setShowAiModal] = useState(false);
  const [aiTopicId, setAiTopicId] = useState('');
  const [aiCount, setAiCount] = useState(5);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiFeedback, setAiFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const ratingBusyRef = useRef(false);
  const prevCourseRef = useRef(activeCourseId);

  useEffect(() => {
    setMountedNow(Date.now());
  }, []);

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

  useEscapeKey(showCreateModal && !creatingCard, () =>
    setShowCreateModal(false)
  );
  useEscapeKey(showAiModal && !aiBusy, () => setShowAiModal(false));

  const previewDeck = useMemo(
    () =>
      buildFlashcardDeck({
        topics,
        questions,
        customFlashcards: userStats?.customFlashcards,
        selectedTopicIds,
        validTopicIds,
        sourceFilter,
        reviewMap: userStats?.flashcardReviews,
        nowMs: mountedNow || 0,
      }),
    [
      topics,
      questions,
      userStats?.customFlashcards,
      userStats?.flashcardReviews,
      selectedTopicIds,
      validTopicIds,
      sourceFilter,
      mountedNow,
    ]
  );

  const currentCard = sessionQueue[cardIndex] ?? null;

  const startDeck = useCallback(
    (cardsToStudy: StudyFlashcard[]) => {
      if (cardsToStudy.length === 0) return;
      soundEngine.playPowerUp();
      setSessionQueue(cardsToStudy);
      setCardIndex(0);
      setIsFlipped(false);
      setReviewedCount(0);
      setKnownCount(0);
      setForgottenCards([]);
      setSessionXp(0);
      setPhase('study');
    },
    []
  );

  const handleRateCard = useCallback(
    async (rating: FlashcardRating) => {
      if (!currentCard || phase !== 'study' || ratingBusyRef.current) return;
      ratingBusyRef.current = true;

      try {
        if (rating === 'known') soundEngine.playCorrect(2);
        else if (rating === 'fuzzy') soundEngine.playClick();
        else soundEngine.playWrong();

        const res = await recordFlashcardReview(currentCard.id, rating);
        setReviewedCount((c) => c + 1);
        setSessionXp((x) => x + res.xpEarned);

        if (rating === 'known' || rating === 'fuzzy') {
          triggerCorrectFeedback(res.xpEarned);
        } else {
          triggerWrongFeedback();
        }

        let nextQueue = sessionQueue;
        if (rating === 'forgot') {
          setForgottenCards((prev) =>
            prev.some((c) => c.id === currentCard.id)
              ? prev
              : [...prev, currentCard]
          );
          if (sessionQueue.length - cardIndex > 1) {
            nextQueue = [...sessionQueue, currentCard];
            setSessionQueue(nextQueue);
          }
        } else if (rating === 'known') {
          setKnownCount((c) => c + 1);
        }

        if (cardIndex + 1 >= nextQueue.length) {
          setPhase('summary');
          if (typeof window !== 'undefined') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        } else {
          setCardIndex((i) => i + 1);
          setIsFlipped(false);
        }
      } finally {
        ratingBusyRef.current = false;
      }
    },
    [
      currentCard,
      phase,
      sessionQueue,
      cardIndex,
      triggerCorrectFeedback,
      triggerWrongFeedback,
    ]
  );

  useEffect(() => {
    if (phase !== 'study' || showCreateModal || showAiModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        soundEngine.playClick();
        setIsFlipped((f) => !f);
      } else if (e.key === '1') {
        e.preventDefault();
        void handleRateCard('forgot');
      } else if (e.key === '2') {
        e.preventDefault();
        void handleRateCard('fuzzy');
      } else if (e.key === '3') {
        e.preventDefault();
        void handleRateCard('known');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, showCreateModal, showAiModal, handleRateCard]);

  const effectiveManualTopicId =
    manualTopicId && topics.some((t) => t.id === manualTopicId)
      ? manualTopicId
      : (topics[0]?.id ?? '');

  const effectiveAiTopicId =
    aiTopicId && topics.some((t) => t.id === aiTopicId)
      ? aiTopicId
      : (selectedTopicIds[0] ?? topics[0]?.id ?? '');

  const handleSaveManualCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveManualTopicId) {
      setCreateError('Cần ít nhất 1 chương để gắn thẻ Flashcard.');
      return;
    }
    setCreatingCard(true);
    setCreateError(null);
    try {
      const targetTopic = topics.find((t) => t.id === effectiveManualTopicId);
      await saveCustomFlashcard({
        topicId: effectiveManualTopicId,
        documentId: targetTopic?.documentId,
        courseId:
          activeCourseId !== ALL_COURSES_ID &&
          activeCourseId !== UNASSIGNED_COURSE_ID
            ? activeCourseId
            : undefined,
        frontLatex: manualFront,
        backLatex: manualBack,
        tag: manualTag,
        source: 'manual',
      });
      soundEngine.playCorrect(1);
      setManualFront('');
      setManualBack('');
      setShowCreateModal(false);
    } catch (err) {
      soundEngine.playWrong();
      setCreateError(
        err instanceof Error ? err.message : 'Không thể lưu thẻ Flashcard.'
      );
    } finally {
      setCreatingCard(false);
    }
  };

  const handleGenerateAiCards = async () => {
    const topic = topics.find((t) => t.id === effectiveAiTopicId);
    if (!topic) return;
    if (!hasApiKey) {
      openSettingsModal('api');
      return;
    }
    setAiBusy(true);
    setAiFeedback(null);
    try {
      const { generateAiFlashcardsForTopic } = await import(
        '@/lib/ai/flashcardAiGenerator'
      );
      const created = await generateAiFlashcardsForTopic({
        topic,
        courseId:
          activeCourseId !== ALL_COURSES_ID &&
          activeCourseId !== UNASSIGNED_COURSE_ID
            ? activeCourseId
            : undefined,
        count: aiCount,
      });
      soundEngine.playCorrect(2);
      setAiFeedback({
        type: 'success',
        message: `Đã tạo xong ${created.length} thẻ Flashcard mới cho "${topic.title}".`,
      });
    } catch (err) {
      soundEngine.playWrong();
      setAiFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Lỗi khi tạo Flashcard bằng AI.',
      });
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <CourseSwitcherBar compact />

      {phase === 'setup' ? (
        <>
          {/* Hero */}
          <section className="rounded-3xl border-2 border-[#18181B] bg-[#EDE9FE] p-5 shadow-tactile">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#7C3AED] text-white shadow-tactile-sm">
                  <Sparkles className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="text-xl font-black text-[#18181B] sm:text-2xl">
                    Flashcard 3D Công Thức &amp; Bản Chất (SRS)
                  </h1>
                  <p className="text-xs font-medium text-[#3F3F46] sm:text-sm">
                    Tự động tổng hợp thẻ <strong>0 tốn token AI</strong> từ
                    công thức cốt lõi, tóm tắt chương &amp; bẫy đề thi hiện có.
                    Lật bằng <kbd className="rounded border border-[#18181B] bg-white px-1 font-mono text-[10px]">Space</kbd>, chấm nhanh bằng phím{' '}
                    <kbd className="rounded border border-[#18181B] bg-white px-1 font-mono text-[10px]">1/2/3</kbd>.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setCreateError(null);
                    setShowCreateModal(true);
                  }}
                  data-testid="open-manual-flashcard-btn"
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm hover:bg-[#FFFDF7]"
                >
                  <Plus className="h-3.5 w-3.5 text-[#059669]" />
                  Thêm thẻ tay
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setAiFeedback(null);
                    setShowAiModal(true);
                  }}
                  data-testid="open-ai-flashcard-btn"
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#FFBE0B] px-3 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm hover:brightness-105"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Tạo thêm bằng AI
                </button>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Chapter Picker */}
            <section className="rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile lg:col-span-7">
              <DocumentChapterPicker
                documents={documents}
                topics={topics}
                questions={questions}
                selectedTopicIds={selectedTopicIds}
                onChangeSelected={setSelectedTopicIds}
              />
            </section>

            {/* Filter & Start */}
            <section className="flex flex-col justify-between space-y-4 rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile lg:col-span-5">
              <div className="space-y-4">
                <div>
                  <h2 className="text-sm font-black text-[#18181B]">
                    2. Chọn Nguồn Thẻ Lật
                  </h2>
                  <p className="mt-0.5 text-xs font-medium text-[#52525B]">
                    Nếu chưa chọn chương nào, hệ thống tự nạp toàn bộ chương
                    trong môn hiện tại.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {SOURCE_FILTERS.map((f) => {
                    const active = sourceFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setSourceFilter(f.id);
                        }}
                        data-testid={`fc-filter-${f.id}`}
                        className={`rounded-xl border-2 px-3 py-1.5 text-xs font-black transition ${
                          active
                            ? 'border-[#18181B] bg-[#7C3AED] text-white shadow-tactile-sm'
                            : 'border-[#D4D4D8] bg-[#FFFDF7] text-[#18181B] hover:border-[#18181B]'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4">
                  <div className="flex items-center justify-between text-xs font-bold text-[#52525B]">
                    <span>Số thẻ sẵn sàng trong bộ lọc</span>
                    <span
                      data-testid="flashcards-ready-count"
                      className="font-mono text-lg font-black text-[#7C3AED]"
                    >
                      {previewDeck.length} thẻ
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-medium text-[#52525B]">
                    Thưởng <strong>+8 XP</strong> khi đánh dấu <em>Đã thuộc</em>{' '}
                    và <strong>+4 XP</strong> cho <em>Mang máng</em> (tối đa 1
                    lần/thẻ/ngày chống farm).
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={previewDeck.length === 0}
                  onClick={() => startDeck(previewDeck)}
                  data-testid="start-flashcards-btn"
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#10B981] px-4 py-3 text-sm font-black text-[#18181B] shadow-tactile transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-50"
                >
                  <Layers className="h-4 w-4" />
                  Bắt Đầu Lật Thẻ ({previewDeck.length} thẻ)
                </button>
                <Link
                  href="/lobby"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-white px-4 py-2 text-xs font-black text-[#18181B] hover:bg-[#FFFDF7]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Quay lại Sảnh Đấu
                </Link>
              </div>
            </section>
          </div>
        </>
      ) : null}

      {phase === 'study' && currentCard ? (
        <div className="mx-auto max-w-3xl space-y-4">
          {/* Study Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#18181B] bg-white px-4 py-3 shadow-tactile-sm">
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] px-3 py-1.5 text-xs font-black text-[#18181B]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Đổi bộ thẻ
            </button>

            <div className="flex items-center gap-2 font-mono text-xs font-black">
              <span
                data-testid="flashcard-progress"
                className="rounded-lg border border-[#18181B] bg-[#EDE9FE] px-2.5 py-1 text-[#5B21B6]"
              >
                Thẻ {cardIndex + 1} / {sessionQueue.length}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-[#18181B] bg-[#FEF9C3] px-2.5 py-1 text-[#854D0E]">
                <Flame className="h-3.5 w-3.5 fill-current text-[#EA580C]" />+
                {sessionXp} XP
              </span>
            </div>
          </div>

          {/* 3D Flip Card Stage */}
          <div
            onClick={() => {
              soundEngine.playClick();
              setIsFlipped((f) => !f);
            }}
            role="button"
            tabIndex={0}
            data-testid="flashcard-stage"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                soundEngine.playClick();
                setIsFlipped((f) => !f);
              }
            }}
            className="cursor-pointer select-none"
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={`${currentCard.id}-${isFlipped ? 'back' : 'front'}`}
                initial={{ opacity: 0, rotateX: -12, scale: 0.98 }}
                animate={{ opacity: 1, rotateX: 0, scale: 1 }}
                exit={{ opacity: 0, rotateX: 12, scale: 0.98 }}
                transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                className={`min-h-[300px] rounded-3xl border-2 border-[#18181B] p-6 shadow-tactile-lg sm:min-h-[340px] sm:p-8 ${
                  isFlipped ? 'bg-[#0F172A] text-white' : 'bg-white text-[#18181B]'
                }`}
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase ${
                        isFlipped
                          ? 'border-[#10B981] bg-[#065F46] text-[#D1FAE5]'
                          : 'border-[#18181B] bg-[#FEF3C7] text-[#92400E]'
                      }`}
                    >
                      {isFlipped ? 'Mặt sau · Lời giải & Công thức' : 'Mặt trước · Thử nhớ lại'}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black ${
                        isFlipped
                          ? 'border-white/20 bg-white/10 text-slate-200'
                          : 'border-[#18181B] bg-[#EFF6FF] text-[#1D4ED8]'
                      }`}
                    >
                      {currentCard.tag}
                    </span>
                  </div>

                  {currentCard.isCustom ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void deleteCustomFlashcard(currentCard.id);
                        const remaining = sessionQueue.filter(
                          (c, i) => !(i === cardIndex && c.id === currentCard.id)
                        );
                        if (remaining.length === 0) {
                          setPhase('setup');
                        } else {
                          setSessionQueue(remaining);
                          setCardIndex((i) => Math.min(i, remaining.length - 1));
                          setIsFlipped(false);
                        }
                      }}
                      title="Xóa thẻ tự tạo"
                      className={`rounded-lg border p-1 ${
                        isFlipped
                          ? 'border-white/20 text-rose-300 hover:bg-white/10'
                          : 'border-[#18181B] bg-[#FFE4E6] text-[#BE123C]'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>

                <div
                  className={`mb-3 text-xs font-bold ${
                    isFlipped ? 'text-slate-300' : 'text-[#52525B]'
                  }`}
                >
                  {currentCard.topicTitle}
                </div>

                <div className="text-sm sm:text-base">
                  <AcademicMarkdown
                    content={
                      isFlipped ? currentCard.backLatex : currentCard.frontLatex
                    }
                    tone={isFlipped ? 'dark' : 'light'}
                    showWarningBadge={false}
                  />
                </div>

                {isFlipped && currentCard.subNoteLatex ? (
                  <div className="mt-4 rounded-2xl border border-white/15 bg-white/5 p-3 text-xs text-slate-200">
                    <AcademicMarkdown
                      content={currentCard.subNoteLatex}
                      tone="dark"
                      showWarningBadge={false}
                    />
                  </div>
                ) : null}

                <div
                  className={`mt-6 text-center text-[11px] font-bold ${
                    isFlipped ? 'text-slate-400' : 'text-[#71717A]'
                  }`}
                >
                  Chạm thẻ hoặc bấm Space để lật {isFlipped ? 'lại Mặt trước' : 'xem Mặt sau'}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Rating Controls */}
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => void handleRateCard('forgot')}
              data-testid="fc-rate-forgot"
              className="flex min-h-[54px] flex-col items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#FFE4E6] px-2 py-2 text-center shadow-tactile-sm transition hover:brightness-95 active:translate-y-[1px] active:shadow-none"
            >
              <span className="text-xs font-black text-[#BE123C]">
                1 · Quên mất
              </span>
              <span className="text-[10px] font-bold text-[#9F1239]">
                Gặp lại cuối phiên
              </span>
            </button>
            <button
              type="button"
              onClick={() => void handleRateCard('fuzzy')}
              data-testid="fc-rate-fuzzy"
              className="flex min-h-[54px] flex-col items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#FEF3C7] px-2 py-2 text-center shadow-tactile-sm transition hover:brightness-95 active:translate-y-[1px] active:shadow-none"
            >
              <span className="text-xs font-black text-[#92400E]">
                2 · Mang máng
              </span>
              <span className="text-[10px] font-bold text-[#854D0E]">
                Ôn lại sau 1 ngày (+4 XP)
              </span>
            </button>
            <button
              type="button"
              onClick={() => void handleRateCard('known')}
              data-testid="fc-rate-known"
              className="flex min-h-[54px] flex-col items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#10B981] px-2 py-2 text-center shadow-tactile-sm transition hover:brightness-105 active:translate-y-[1px] active:shadow-none"
            >
              <span className="text-xs font-black text-[#18181B]">
                3 · Đã thuộc
              </span>
              <span className="text-[10px] font-bold text-[#065F46]">
                SRS 3–14 ngày (+8 XP)
              </span>
            </button>
          </div>
        </div>
      ) : null}

      {phase === 'summary' ? (
        <div
          data-testid="flashcards-summary"
          className="mx-auto max-w-xl space-y-5 rounded-3xl border-2 border-[#18181B] bg-white p-6 text-center shadow-tactile-lg"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#10B981] text-[#18181B] shadow-tactile-sm">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <div>
            <h2 className="text-2xl font-black text-[#18181B]">
              Hoàn Thành Phiên Lật Thẻ!
            </h2>
            <p className="mt-1 text-xs font-medium text-[#52525B]">
              Lịch ôn tập SRS đã được cập nhật và đồng bộ đám mây.
            </p>
          </div>

          <SessionCelebrationBanner
            xpEarned={sessionXp}
            celebrationKey={`fc-${reviewedCount}-${knownCount}-${sessionXp}`}
            title="Xuất sắc hoàn thành bộ thẻ!"
            subtitle={`Đã lật ${reviewedCount} lượt · Đã thuộc ${knownCount} thẻ`}
          />

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border-2 border-[#18181B] bg-[#EDE9FE] p-3">
              <div className="text-[11px] font-bold text-[#5B21B6]">Đã lật</div>
              <div className="mt-1 font-mono text-xl font-black text-[#18181B]">
                {reviewedCount}
              </div>
            </div>
            <div className="rounded-2xl border-2 border-[#18181B] bg-[#ECFDF5] p-3">
              <div className="text-[11px] font-bold text-[#065F46]">Đã thuộc</div>
              <div className="mt-1 font-mono text-xl font-black text-[#059669]">
                {knownCount}
              </div>
            </div>
            <div className="rounded-2xl border-2 border-[#18181B] bg-[#FEF9C3] p-3">
              <div className="text-[11px] font-bold text-[#854D0E]">XP kiếm được</div>
              <div className="mt-1 font-mono text-xl font-black text-[#EA580C]">
                +{sessionXp}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-2.5">
            {forgottenCards.length > 0 ? (
              <button
                type="button"
                onClick={() => startDeck(forgottenCards)}
                className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#F43F5E] px-4 py-2.5 text-xs font-black text-white shadow-tactile-sm"
              >
                <RotateCcw className="h-4 w-4" />
                Ôn lại {forgottenCards.length} thẻ Quên
              </button>
            ) : null}
            <Link
              href={
                selectedTopicIds.length > 0
                  ? `/mock-exam?topics=${encodeURIComponent(selectedTopicIds.join(','))}`
                  : '/mock-exam'
              }
              className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#2563EB] px-4 py-2.5 text-xs font-black text-white shadow-tactile-sm"
            >
              <Swords className="h-4 w-4" />
              Vào Thi Thử Ngay
            </Link>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] px-4 py-2.5 text-xs font-black text-[#18181B] shadow-tactile-sm"
            >
              Chọn bộ thẻ khác
            </button>
          </div>
        </div>
      ) : null}

      {/* Modal: Manual Flashcard with Live KaTeX Preview */}
      {showCreateModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/65 p-3 backdrop-blur-sm sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Thêm thẻ Flashcard thủ công"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-2 border-[#18181B] bg-[#FFFDF7] shadow-2xl">
            <div className="flex items-center justify-between border-b-2 border-[#18181B] bg-white px-5 py-3.5">
              <h3 className="text-base font-black text-[#18181B]">
                Tạo Thẻ Flashcard Mới (Live KaTeX Preview)
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-xl border-2 border-[#18181B] bg-white p-1.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveManualCard(e)}
              className="flex-1 space-y-4 overflow-y-auto p-5"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#52525B]">
                    Gắn vào chương
                  </label>
                  <select
                    value={effectiveManualTopicId}
                    onChange={(e) => setManualTopicId(e.target.value)}
                    className="w-full rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs font-bold text-[#18181B]"
                  >
                    {topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#52525B]">
                    Nhãn thẻ
                  </label>
                  <input
                    type="text"
                    value={manualTag}
                    onChange={(e) => setManualTag(e.target.value)}
                    className="w-full rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs font-bold text-[#18181B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#52525B]">
                    Mặt trước (Markdown + KaTeX)
                  </label>
                  <textarea
                    rows={4}
                    value={manualFront}
                    onChange={(e) => setManualFront(e.target.value)}
                    placeholder="VD: Điều kiện cộng hưởng mạch RLC nối tiếp?"
                    className="w-full rounded-xl border-2 border-[#18181B] bg-white p-2.5 font-mono text-xs text-[#18181B]"
                  />
                  <div className="mt-1.5 min-h-[56px] rounded-xl border border-[#D4D4D8] bg-white p-2 text-xs">
                    <AcademicMarkdown
                      content={manualFront || '*Xem trước mặt trước...*'}
                      showWarningBadge={false}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#52525B]">
                    Mặt sau (Đáp án &amp; công thức)
                  </label>
                  <textarea
                    rows={4}
                    value={manualBack}
                    onChange={(e) => setManualBack(e.target.value)}
                    placeholder="VD: $$\omega = \frac{1}{\sqrt{LC}}, \; Z_{\min} = R$$"
                    className="w-full rounded-xl border-2 border-[#18181B] bg-white p-2.5 font-mono text-xs text-[#18181B]"
                  />
                  <div className="mt-1.5 min-h-[56px] rounded-xl border border-[#D4D4D8] bg-[#0F172A] p-2 text-xs text-white">
                    <AcademicMarkdown
                      content={manualBack || '*Xem trước mặt sau...*'}
                      tone="dark"
                      showWarningBadge={false}
                    />
                  </div>
                </div>
              </div>

              {createError ? (
                <div className="rounded-xl border border-[#F43F5E] bg-[#FFE4E6] px-3 py-2 text-xs font-bold text-[#9F1239]">
                  {createError}
                </div>
              ) : null}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-xl border-2 border-[#18181B] bg-white px-4 py-2 text-xs font-black text-[#18181B]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={creatingCard}
                  className="rounded-xl border-2 border-[#18181B] bg-[#10B981] px-4 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm"
                >
                  Lưu Thẻ Flashcard
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal: Optional AI Flashcard Generator */}
      {showAiModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/65 p-3 backdrop-blur-sm sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Tạo thêm thẻ Flashcard bằng AI"
        >
          <div className="w-full max-w-md space-y-4 rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[#18181B]">
                Tạo Thêm Thẻ Flashcard Bằng AI
              </h3>
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => setShowAiModal(false)}
                className="rounded-xl border-2 border-[#18181B] bg-white p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#52525B]">
                Chọn chương muốn tạo thêm thẻ
              </label>
              <select
                value={effectiveAiTopicId}
                disabled={aiBusy}
                onChange={(e) => setAiTopicId(e.target.value)}
                className="w-full rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] px-3 py-2 text-xs font-bold text-[#18181B]"
              >
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#52525B]">
                Số thẻ tạo thêm
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[3, 5, 8].map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={aiBusy}
                    onClick={() => setAiCount(n)}
                    className={`rounded-xl border-2 border-[#18181B] py-2 font-mono text-xs font-black ${
                      aiCount === n
                        ? 'bg-[#7C3AED] text-white'
                        : 'bg-[#FFFDF7] text-[#18181B]'
                    }`}
                  >
                    {n} thẻ
                  </button>
                ))}
              </div>
            </div>

            {aiFeedback ? (
              <div
                className={`rounded-xl border-2 px-3 py-2 text-xs font-bold ${
                  aiFeedback.type === 'success'
                    ? 'border-[#10B981] bg-[#D1FAE5] text-[#065F46]'
                    : 'border-[#F43F5E] bg-[#FFE4E6] text-[#9F1239]'
                }`}
              >
                {aiFeedback.message}
              </div>
            ) : null}

            <button
              type="button"
              disabled={aiBusy || !effectiveAiTopicId}
              onClick={() => void handleGenerateAiCards()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#FFBE0B] px-4 py-2.5 text-xs font-black text-[#18181B] shadow-tactile-sm disabled:opacity-50"
            >
              {aiBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {hasApiKey
                ? aiBusy
                  ? 'Đang tạo thẻ...'
                  : 'Sinh Thẻ Bằng AI Ngay'
                : 'Nhập API Key để dùng AI'}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function FlashcardsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-3xl border-2 border-[#18181B] bg-white p-8 text-center text-sm font-bold text-[#18181B]">
          Đang tải Flashcard 3D &amp; SRS...
        </div>
      }
    >
      <FlashcardsContent />
    </Suspense>
  );
}

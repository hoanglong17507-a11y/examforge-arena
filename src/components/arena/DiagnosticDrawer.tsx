'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertOctagon,
  BookOpenCheck,
  CheckCircle2,
  FileText,
  Loader2,
  MessageSquareText,
  Pencil,
  RotateCcw,
  Send,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import { AcademicMarkdown } from '@/components/academic/AcademicMarkdown';
import {
  askSocraticTutor,
  generateRedemptionVariant,
  type SocraticMessage,
} from '@/lib/ai/socraticTutor';
import { evaluateAnswer } from '@/lib/math/answerEvaluator';
import { db, ensureUserStats } from '@/lib/db/dexie';
import { soundEngine } from '@/lib/audio/soundEngine';
import type { OptionId, QuestionRecord } from '@/types/arena';

interface DiagnosticDrawerProps {
  isOpen: boolean;
  question: QuestionRecord;
  topicTitle: string;
  chosenOptionIds: OptionId[];
  chosenText: string;
  isCorrect: boolean;
  onClose: () => void;
  onOpenEditor: () => void;
  onOpenSource?: () => void;
  onRedemptionCleared?: (xpEarned: number) => void;
}

export function DiagnosticDrawer({
  isOpen,
  question,
  topicTitle,
  chosenOptionIds,
  chosenText,
  isCorrect,
  onClose,
  onOpenEditor,
  onOpenSource,
  onRedemptionCleared,
}: DiagnosticDrawerProps) {
  const [messages, setMessages] = useState<SocraticMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isTutorThinking, setIsTutorThinking] = useState(false);

  const [isGeneratingVariant, setIsGeneratingVariant] = useState(false);
  const [redemptionVariant, setRedemptionVariant] =
    useState<QuestionRecord | null>(null);
  const [variantSource, setVariantSource] = useState<'ai' | 'offline_demo'>(
    'offline_demo'
  );
  const [variantSelectedIds, setVariantSelectedIds] = useState<OptionId[]>([]);
  const [variantShortText, setVariantShortText] = useState('');
  const [variantResult, setVariantResult] = useState<{
    checked: boolean;
    passed: boolean;
    message: string;
  } | null>(null);

  // Reset state whenever switching to another question
  useEffect(() => {
    setMessages([]);
    setChatInput('');
    setRedemptionVariant(null);
    setVariantSelectedIds([]);
    setVariantShortText('');
    setVariantResult(null);
  }, [question.id]);

  const chosenOptions = question.options.filter((opt) =>
    chosenOptionIds.includes(opt.id)
  );

  const handleAskTutor = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isTutorThinking) return;

    soundEngine.playClick();
    const nextHistory: SocraticMessage[] = [
      ...messages,
      { role: 'user', text: trimmed },
    ];
    setMessages(nextHistory);
    setChatInput('');
    setIsTutorThinking(true);

    try {
      const res = await askSocraticTutor({
        question,
        chosenOptionIds,
        chosenText,
        history: messages,
        userMessage: trimmed,
      });
      setMessages([
        ...nextHistory,
        { role: 'model', text: res.reply },
      ]);
    } catch (err) {
      setMessages([
        ...nextHistory,
        {
          role: 'model',
          text:
            err instanceof Error
              ? `Không thể kết nối Gia sư AI: ${err.message}`
              : 'Lỗi không xác định từ Gia sư Socratic.',
        },
      ]);
    } finally {
      setIsTutorThinking(false);
    }
  };

  const handleTriggerRedemption = async () => {
    if (isGeneratingVariant) return;
    soundEngine.playPowerUp();
    setIsGeneratingVariant(true);
    setVariantResult(null);
    setVariantSelectedIds([]);
    setVariantShortText('');

    try {
      const { variant, source } = await generateRedemptionVariant({
        question,
        topicTitle,
      });
      setRedemptionVariant(variant);
      setVariantSource(source);
    } finally {
      setIsGeneratingVariant(false);
    }
  };

  const handleSubmitVariant = async (overrideIds?: OptionId[]) => {
    if (!redemptionVariant) return;
    const ids = overrideIds ?? variantSelectedIds;
    const res = evaluateAnswer(redemptionVariant, {
      selectedOptionIds: ids,
      shortAnswerText: variantShortText,
    });

    if (res.isCorrect) {
      soundEngine.playCorrect(3);
      await ensureUserStats();
      await db.userStats
        .where('id')
        .equals('singleton')
        .modify((s) => {
          s.totalXp += 80;
        });
      setVariantResult({
        checked: true,
        passed: true,
        message: 'Phục thù thành công! +80 XP gỡ điểm vào tài khoản.',
      });
      onRedemptionCleared?.(80);
    } else {
      soundEngine.playWrong();
      setVariantResult({
        checked: true,
        passed: false,
        message: `Chưa chuẩn: ${res.reason} Hãy đọc lại gợi ý ở trên và thử lại!`,
      });
    }
  };

  return (
    <AnimatePresence>
      {isOpen ? (
        <motion.section
          initial={{ opacity: 0, y: 36 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ type: 'spring', stiffness: 320, damping: 28 }}
          data-testid="diagnostic-drawer"
          className="rounded-2xl border-2 border-arena-coral/50 bg-arena-surface p-5 shadow-2xl"
        >
          {/* Drawer Header */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-arena-border pb-3">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                  isCorrect
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-arena-coral/20 text-arena-coral'
                }`}
              >
                {isCorrect ? (
                  <BookOpenCheck className="h-5 w-5" />
                ) : (
                  <AlertOctagon className="h-5 w-5" />
                )}
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">
                  {isCorrect
                    ? 'Phân Tích Bản Chất & Gia Sư Socratic'
                    : 'Ngăn Chẩn Đoán & Sửa Lỗi Tư Duy Tức Thì'}
                </h3>
                <p className="text-xs text-slate-400">
                  Bẫy trọng tâm:{' '}
                  <span className="font-semibold text-amber-300">
                    {question.trapCategory}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {question.sourcePage && onOpenSource ? (
                <button
                  type="button"
                  onClick={onOpenSource}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Xem Trang {question.sourcePage}
                </button>
              ) : null}
              <button
                type="button"
                onClick={onOpenEditor}
                className="inline-flex items-center gap-1.5 rounded-xl border border-arena-border bg-arena-elevated px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-arena-electric"
              >
                <Pencil className="h-3.5 w-3.5 text-sky-300" />
                Sửa câu này (E)
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Thu gọn ngăn phân tích"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-arena-elevated hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left: Section 1 (Trap Diagnosis) + Section 2 (Step-by-step Solution) */}
            <div className="space-y-4 lg:col-span-7">
              {/* 1. Chẩn đoán bẫy */}
              <div
                data-testid="trap-diagnosis-panel"
                className={`rounded-xl border p-4 ${
                  isCorrect
                    ? 'border-emerald-500/35 bg-emerald-500/10'
                    : 'border-rose-500/40 bg-rose-950/25'
                }`}
              >
                <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-rose-300">
                  1. Chẩn đoán bẫy từ lựa chọn của bạn
                </div>

                {question.type === 'short_answer' ? (
                  <div className="text-xs leading-relaxed text-slate-200">
                    {isCorrect ? (
                      <span>
                        Bạn nhập <strong className="font-mono">{chosenText}</strong>{' '}
                        — đạt chuẩn SI và dung sai cho phép.
                      </span>
                    ) : (
                      <span>
                        Bạn đã nhập{' '}
                        <strong className="font-mono text-rose-300">
                          {chosenText || '(bỏ trống)'}
                        </strong>
                        . Đáp án chuẩn là{' '}
                        <strong className="font-mono text-emerald-300">
                          {question.shortAnswerSpec?.acceptedTexts[0] ??
                            question.shortAnswerSpec?.numericValue}
                          {question.shortAnswerSpec?.unit
                            ? ` ${question.shortAnswerSpec.unit}`
                            : ''}
                        </strong>
                        . Hãy kiểm tra quy đổi đơn vị SI và hệ số nguyên hàm/đạo
                        hàm.
                      </span>
                    )}
                  </div>
                ) : chosenOptions.length > 0 ? (
                  <div className="space-y-2">
                    {chosenOptions.map((opt) => (
                      <div
                        key={opt.id}
                        className="rounded-lg border border-white/10 bg-arena-canvas/70 p-2.5 text-xs"
                      >
                        <div className="mb-1 font-bold text-amber-300">
                          Bạn đã chọn Phương án {opt.id}:
                        </div>
                        <AcademicMarkdown
                          content={opt.trapDiagnosis}
                          showWarningBadge={false}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-300">
                    Hết giờ trước khi chọn đáp án. Đáp án đúng là{' '}
                    <strong>{question.correctOptionIds.join(', ')}</strong>.
                  </p>
                )}
              </div>

              {/* 2. Lời giải bản chất từng bước */}
              <div className="rounded-xl border border-sky-500/30 bg-sky-950/20 p-4">
                <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-sky-300">
                  2. Lời giải bản chất từng bước &amp; Mẹo kiểm tra
                </div>
                <div className="text-xs leading-relaxed">
                  <AcademicMarkdown content={question.stepByStepSolutionLatex} />
                </div>
              </div>
            </div>

            {/* Right: Section 3 (Socratic 1-Click Tutor) + Section 4 (Instant Redemption) */}
            <div className="space-y-4 lg:col-span-5">
              {/* 3. Hỏi nhanh Gia sư Socratic */}
              <div className="rounded-xl border border-arena-border bg-arena-canvas/70 p-4">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  <MessageSquareText className="h-4 w-4" />
                  3. Hỏi nhanh Gia sư Socratic (1-Click)
                </div>

                <div className="mb-2.5 flex flex-wrap gap-1.5">
                  {question.socraticPrompts.map((prompt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={isTutorThinking}
                      onClick={() => void handleAskTutor(prompt)}
                      className="rounded-lg border border-arena-border bg-arena-surface px-2.5 py-1.5 text-left text-[11px] font-medium text-sky-200 transition hover:border-arena-electric hover:bg-arena-elevated disabled:opacity-50 [&_.academic-markdown]:text-sky-200"
                    >
                      <AcademicMarkdown
                        content={prompt}
                        showWarningBadge={false}
                      />
                    </button>
                  ))}
                </div>

                {messages.length > 0 ? (
                  <div
                    data-testid="socratic-chat-log"
                    className="mb-2.5 max-h-48 space-y-2 overflow-y-auto pr-1"
                  >
                    {messages.map((msg, i) => (
                      <div
                        key={i}
                        className={`rounded-xl p-2.5 text-xs ${
                          msg.role === 'user'
                            ? 'ml-6 border border-arena-electric/35 bg-arena-electric/15 text-white'
                            : 'mr-2 border border-arena-border bg-arena-surface text-slate-100'
                        }`}
                      >
                        <AcademicMarkdown
                          content={msg.text}
                          showWarningBadge={false}
                        />
                      </div>
                    ))}
                    {isTutorThinking ? (
                      <div className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Gia sư đang phân tích...
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleAskTutor(chatInput);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Hỏi vặn lại bước biến đổi..."
                    className="flex-1 rounded-xl border border-arena-border bg-arena-surface px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-arena-electric focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!chatInput.trim() || isTutorThinking}
                    aria-label="Gửi câu hỏi cho gia sư"
                    className="rounded-xl bg-arena-electric px-3 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>

              {/* 4. Phục thù ngay (Instant Redemption) */}
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                    <Swords className="h-4 w-4" />
                    4. Phục thù ngay (Biến thể gỡ điểm)
                  </span>
                  <button
                    type="button"
                    disabled={isGeneratingVariant}
                    onClick={() => void handleTriggerRedemption()}
                    data-testid="instant-redemption-btn"
                    className="inline-flex items-center gap-1.5 rounded-xl border-b-2 border-arena-emeraldDark bg-arena-emerald px-3 py-1.5 text-xs font-extrabold text-arena-canvas transition active:translate-y-0.5 disabled:opacity-50"
                  >
                    {isGeneratingVariant ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="h-3.5 w-3.5" />
                    )}
                    {redemptionVariant ? 'Đổi biến thể khác' : 'Phục thù ngay'}
                  </button>
                </div>

                {!redemptionVariant ? (
                  <p className="text-xs text-slate-300">
                    Sinh tức thì 1 câu biến thể cùng bản chất để bạn làm lại
                    ngay tại chỗ và nhận <strong className="text-emerald-300">+80 XP</strong> gỡ điểm.
                  </p>
                ) : (
                  <div
                    data-testid="redemption-variant-box"
                    className="mt-2 space-y-2.5 rounded-xl border border-arena-border bg-arena-canvas/80 p-3"
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase text-sky-300">
                      <span>
                        <Sparkles className="mr-1 inline h-3 w-3" />
                        Câu biến thể ({variantSource === 'ai' ? 'AI Biến Thể' : 'Demo Biến Thể'})
                      </span>
                    </div>

                    <div className="text-xs">
                      <AcademicMarkdown
                        content={redemptionVariant.stemLatex}
                        showWarningBadge={false}
                      />
                    </div>

                    {redemptionVariant.type === 'short_answer' ? (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={variantShortText}
                          onChange={(e) => setVariantShortText(e.target.value)}
                          placeholder="Nhập đáp án biến thể..."
                          className="flex-1 rounded-lg border border-arena-border bg-arena-surface px-2.5 py-1.5 font-mono text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSubmitVariant()}
                          className="rounded-lg bg-arena-emerald px-3 py-1.5 text-xs font-bold text-arena-canvas"
                        >
                          Chấm
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {redemptionVariant.options.map((opt) => {
                          const picked = variantSelectedIds.includes(opt.id);
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                if (redemptionVariant.type === 'multi_choice') {
                                  setVariantSelectedIds((prev) =>
                                    prev.includes(opt.id)
                                      ? prev.filter((x) => x !== opt.id)
                                      : [...prev, opt.id]
                                  );
                                } else {
                                  setVariantSelectedIds([opt.id]);
                                  void handleSubmitVariant([opt.id]);
                                }
                              }}
                              data-testid={`redemption-opt-${opt.id}`}
                              className={`flex w-full items-start gap-2 rounded-lg border p-2 text-left text-xs transition ${
                                picked
                                  ? 'border-arena-electric bg-arena-electric/20 text-white'
                                  : 'border-arena-border bg-arena-surface text-slate-200 hover:border-slate-500'
                              }`}
                            >
                              <span className="font-mono font-bold text-amber-300">
                                {opt.id}.
                              </span>
                              <div className="min-w-0 flex-1">
                                <AcademicMarkdown
                                  content={opt.contentLatex}
                                  showWarningBadge={false}
                                />
                              </div>
                            </button>
                          );
                        })}

                        {redemptionVariant.type === 'multi_choice' ? (
                          <button
                            type="button"
                            disabled={variantSelectedIds.length === 0}
                            onClick={() => void handleSubmitVariant()}
                            className="w-full rounded-lg bg-arena-emerald py-1.5 text-xs font-extrabold text-arena-canvas disabled:opacity-50"
                          >
                            Kiểm tra biến thể
                          </button>
                        ) : null}
                      </div>
                    )}

                    {variantResult ? (
                      <div
                        data-testid="redemption-result-msg"
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-bold ${
                          variantResult.passed
                            ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200'
                            : 'border-rose-500/45 bg-rose-500/15 text-rose-200'
                        }`}
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>{variantResult.message}</span>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          </div>
        </motion.section>
      ) : null}
    </AnimatePresence>
  );
}

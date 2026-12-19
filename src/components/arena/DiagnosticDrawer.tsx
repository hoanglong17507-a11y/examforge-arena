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
import { scheduleBackgroundCloudSync } from '@/lib/cloud/syncEngine';
import { soundEngine } from '@/lib/audio/soundEngine';
import { getEffectiveSpendableXp } from '@/lib/engine/petEconomy';
import { useStudyFeedbackActions } from '@/components/feedback/StudyFeedbackContext';
import type { OptionId, QuestionRecord } from '@/types/arena';

const FRIENDLY_ROAST_QUIPS: readonly string[] = [
  'Trùm vừa lừa bạn pha đổi dấu kinh điển rồi — bấm Phục thù đập lại ngay!',
  'Suýt nữa thì ăn trọn điểm, bẫy này năm nào đi thi cũng có đứa dính!',
  'Ái chà, quên check điều kiện biên rồi kìa — vả lại câu biến thể gỡ danh dự thôi!',
  'Đề đánh lừa thị giác đỉnh thật, đọc chậm nửa nhịp là né được ngay!',
  'Dính chưởng hệ số rồi! Bình tĩnh bấm Phục thù lấy lại +80 XP nào.',
  'Đổi đơn vị SI chưa đó bạn hiền? Trùm thích những pha thiếu số 10 mũ lắm!',
  'Một giây lướt nhanh bằng ba trang nháp — xử đẹp câu biến thể liền đi!',
  'Câu này sinh viên toàn trượt ở bước chuyển vế, may là mình dính trước khi thi thật!',
  'Ơ kìa, công thức nhớ đúng mà dấu trừ lại đi du lịch mất rồi!',
  'Không sao hết! Ngã ở bẫy nào thì đứng dậy gặt lại điểm ngay ở bẫy đó!',
  'Bẫy kinh điển của giảng viên đây rồi — xem chẩn đoán 10s xong phục thù luôn!',
  'Thần tốc rất tốt nhưng đừng để mất oan điểm ở trường hợp suy biến nhé!',
];

function pickStableQuip(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return FRIENDLY_ROAST_QUIPS[hash % FRIENDLY_ROAST_QUIPS.length];
}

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
  const { triggerCorrectFeedback, triggerWrongFeedback } =
    useStudyFeedbackActions();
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
  const roastQuip = pickStableQuip(
    `${question.id}:${chosenOptionIds.join(',')}:${chosenText}`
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
    if (!redemptionVariant || variantResult?.passed) return;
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
          s.spendableXp = getEffectiveSpendableXp(s) + 80;
          s.updatedAt = Date.now();
        });
      scheduleBackgroundCloudSync();
      triggerCorrectFeedback(80);
      setVariantResult({
        checked: true,
        passed: true,
        message: 'Phục thù thành công! +80 XP gỡ điểm vào tài khoản.',
      });
      onRedemptionCleared?.(80);
    } else {
      soundEngine.playWrong();
      triggerWrongFeedback();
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
          className="rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile-lg"
        >
          {/* Drawer Header */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#18181B] pb-3">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#18181B] shadow-tactile-sm ${
                  isCorrect
                    ? 'bg-[#D1FAE5] text-[#059669]'
                    : 'bg-[#FFE4E6] text-[#E11D48]'
                }`}
              >
                {isCorrect ? (
                  <BookOpenCheck className="h-5 w-5" />
                ) : (
                  <AlertOctagon className="h-5 w-5" />
                )}
              </div>
              <div>
                <h3 className="text-base font-black text-[#18181B]">
                  {isCorrect
                    ? 'Phân Tích Bản Chất & Gia Sư Socratic'
                    : 'Ngăn Chẩn Đoán & Sửa Lỗi Tư Duy Tức Thì'}
                </h3>
                <p className="text-xs font-medium text-[#52525B]">
                  Bẫy trọng tâm:{' '}
                  <span className="font-black text-[#D97706]">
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
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#EFF6FF] px-3 py-1.5 text-xs font-black text-[#1D4ED8] hover:bg-[#DBEAFE]"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Xem Trang {question.sourcePage}
                </button>
              ) : null}
              <button
                type="button"
                onClick={onOpenEditor}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-white px-3 py-1.5 text-xs font-black text-[#18181B] hover:bg-[#FEF9C3]"
              >
                <Pencil className="h-3.5 w-3.5 text-[#2563EB]" />
                Sửa câu này (E)
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Thu gọn ngăn phân tích"
                className="rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] p-1.5 text-[#18181B] hover:bg-[#F4F4F5]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Witty teammate quip banner when wrong */}
          {!isCorrect ? (
            <div
              data-testid="roast-quip-banner"
              className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border-2 border-[#18181B] bg-[#FEF9C3] px-3.5 py-2.5 text-xs shadow-tactile-sm"
            >
              <span className="font-extrabold text-[#854D0E]">
                💬 {roastQuip}
              </span>
              <button
                type="button"
                disabled={isGeneratingVariant}
                onClick={() => void handleTriggerRedemption()}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#FFBE0B] px-3 py-1 text-[11px] font-black text-[#18181B] hover:brightness-105 disabled:opacity-50"
              >
                <Swords className="h-3.5 w-3.5" />
                Phục thù ngay
              </button>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left: Section 1 (Trap Diagnosis) + Section 2 (Step-by-step Solution) */}
            <div className="space-y-4 lg:col-span-7">
              {/* 1. Chẩn đoán bẫy */}
              <div
                data-testid="trap-diagnosis-panel"
                className={`rounded-2xl border-2 border-[#18181B] p-4 ${
                  isCorrect ? 'bg-[#ECFDF5]' : 'bg-[#FFF1F3]'
                }`}
              >
                <div
                  className={`mb-2 text-xs font-black uppercase tracking-wider ${
                    isCorrect ? 'text-[#065F46]' : 'text-[#BE123C]'
                  }`}
                >
                  1. Chẩn đoán bẫy từ lựa chọn của bạn
                </div>

                {question.type === 'short_answer' ? (
                  <div className="text-xs font-medium leading-relaxed text-[#18181B]">
                    {isCorrect ? (
                      <span>
                        Bạn nhập <strong className="font-mono">{chosenText}</strong>{' '}
                        — đạt chuẩn SI và dung sai cho phép.
                      </span>
                    ) : (
                      <span>
                        Bạn đã nhập{' '}
                        <strong className="font-mono text-[#E11D48]">
                          {chosenText || '(bỏ trống)'}
                        </strong>
                        . Đáp án chuẩn là{' '}
                        <strong className="font-mono text-[#059669]">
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
                        className="rounded-xl border-2 border-[#18181B] bg-white p-2.5 text-xs"
                      >
                        <div className="mb-1 font-black text-[#BE123C]">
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
                  <p className="text-xs font-medium text-[#18181B]">
                    Hết giờ trước khi chọn đáp án. Đáp án đúng là{' '}
                    <strong>{question.correctOptionIds.join(', ')}</strong>.
                  </p>
                )}
              </div>

              {/* 2. Lời giải bản chất từng bước */}
              <div className="rounded-2xl border-2 border-[#18181B] bg-[#F8FAFC] p-4">
                <div className="mb-2 text-xs font-black uppercase tracking-wider text-[#2563EB]">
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
              <div className="rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#854D0E]">
                  <MessageSquareText className="h-4 w-4 text-[#D97706]" />
                  3. Hỏi nhanh Gia sư Socratic (1-Click)
                </div>

                <div className="mb-2.5 flex flex-wrap gap-1.5">
                  {question.socraticPrompts.map((prompt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={isTutorThinking}
                      onClick={() => void handleAskTutor(prompt)}
                      className="rounded-xl border-2 border-[#18181B] bg-white px-2.5 py-1.5 text-left text-[11px] font-bold text-[#18181B] transition hover:bg-[#EFF6FF] disabled:opacity-50"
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
                        className={`rounded-xl border-2 border-[#18181B] p-2.5 text-xs ${
                          msg.role === 'user'
                            ? 'ml-6 bg-[#EFF6FF] text-[#18181B]'
                            : 'mr-2 bg-white text-[#18181B]'
                        }`}
                      >
                        <AcademicMarkdown
                          content={msg.text}
                          showWarningBadge={false}
                        />
                      </div>
                    ))}
                    {isTutorThinking ? (
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52525B]">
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
                    className="flex-1 rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs font-medium text-[#18181B] placeholder-[#71717A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                  <button
                    type="submit"
                    disabled={!chatInput.trim() || isTutorThinking}
                    aria-label="Gửi câu hỏi cho gia sư"
                    className="rounded-xl border-2 border-[#18181B] bg-[#2563EB] px-3 py-2 text-xs font-black text-white hover:brightness-110 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>

              {/* 4. Phục thù ngay (Instant Redemption) */}
              <div className="rounded-2xl border-2 border-[#18181B] bg-[#ECFDF5] p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#065F46]">
                    <Swords className="h-4 w-4" />
                    4. Phục thù ngay
                  </span>
                  <button
                    type="button"
                    disabled={isGeneratingVariant}
                    onClick={() => void handleTriggerRedemption()}
                    data-testid="instant-redemption-btn"
                    className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#FFBE0B] px-3 py-1.5 text-xs font-black text-[#18181B] shadow-tactile-sm transition active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50"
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
                  <p className="text-xs font-medium text-[#065F46]">
                    Sinh tức thì 1 câu biến thể cùng bản chất để bạn làm lại
                    ngay tại chỗ và nhận <strong className="font-black">+80 XP</strong> gỡ điểm.
                  </p>
                ) : (
                  <div
                    data-testid="redemption-variant-box"
                    className="mt-2 space-y-2.5 rounded-2xl border-2 border-[#18181B] bg-white p-3"
                  >
                    <div className="flex items-center justify-between text-[10px] font-black uppercase text-[#2563EB]">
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
                          disabled={Boolean(variantResult?.passed)}
                          onChange={(e) => setVariantShortText(e.target.value)}
                          placeholder="Nhập đáp án biến thể..."
                          className="flex-1 rounded-xl border-2 border-[#18181B] bg-white px-2.5 py-1.5 font-mono text-xs text-[#18181B] disabled:opacity-60"
                        />
                        <button
                          type="button"
                          disabled={Boolean(variantResult?.passed)}
                          onClick={() => void handleSubmitVariant()}
                          className="rounded-xl border-2 border-[#18181B] bg-[#10B981] px-3 py-1.5 text-xs font-black text-[#18181B] disabled:opacity-50"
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
                              disabled={Boolean(variantResult?.passed)}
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
                              className={`flex w-full items-start gap-2 rounded-xl border-2 border-[#18181B] p-2 text-left text-xs transition ${
                                picked
                                  ? 'bg-[#EFF6FF] text-[#18181B]'
                                  : 'bg-[#FFFDF7] text-[#18181B] hover:bg-[#F4F4F5]'
                              }`}
                            >
                              <span className="font-mono font-black text-[#2563EB]">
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
                            disabled={
                              Boolean(variantResult?.passed) ||
                              variantSelectedIds.length === 0
                            }
                            onClick={() => void handleSubmitVariant()}
                            className="w-full rounded-xl border-2 border-[#18181B] bg-[#10B981] py-1.5 text-xs font-black text-[#18181B] disabled:opacity-50"
                          >
                            Kiểm tra biến thể
                          </button>
                        ) : null}
                      </div>
                    )}

                    {variantResult ? (
                      <div
                        data-testid="redemption-result-msg"
                        className={`flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] px-2.5 py-2 text-xs font-black ${
                          variantResult.passed
                            ? 'bg-[#D1FAE5] text-[#065F46]'
                            : 'bg-[#FFE4E6] text-[#9F1239]'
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

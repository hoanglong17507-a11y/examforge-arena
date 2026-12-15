'use client';

import { useEffect } from 'react';
import type { OptionId, QuestionRecord } from '@/types/arena';

const OPTION_KEYS: OptionId[] = ['A', 'B', 'C', 'D'];

interface UseQuizKeyboardShortcutsOptions {
  disabled?: boolean;
  submitted: boolean;
  isEditorOpen: boolean;
  currentQuestion: QuestionRecord | null;
  selectedIdsLength: number;
  eliminatedIds: OptionId[];
  onNext: () => void;
  onSubmit: () => void | Promise<void>;
  onToggleOption: (id: OptionId) => void;
  onOpenEditor: () => void;
  onHint: () => void;
}

/**
 * Xử lý phím tắt chung cho Đấu Trường & Đấu Trùm:
 * 1–4 / A–D chọn phương án, H gợi ý, E sửa trực tiếp, Enter nộp / sang câu tiếp.
 */
export function useQuizKeyboardShortcuts({
  disabled = false,
  submitted,
  isEditorOpen,
  currentQuestion,
  selectedIdsLength,
  eliminatedIds,
  onNext,
  onSubmit,
  onToggleOption,
  onOpenEditor,
  onHint,
}: UseQuizKeyboardShortcutsOptions): void {
  useEffect(() => {
    if (disabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      const isTyping =
        tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Enter') {
        if (isEditorOpen) return;
        if (submitted) {
          e.preventDefault();
          onNext();
        } else if (
          currentQuestion?.type === 'short_answer' ||
          (currentQuestion?.type === 'multi_choice' && selectedIdsLength > 0)
        ) {
          e.preventDefault();
          void onSubmit();
        }
        return;
      }

      if (isTyping || isEditorOpen || !currentQuestion) return;

      const upper = e.key.toUpperCase();
      if (upper === 'E') {
        e.preventDefault();
        onOpenEditor();
        return;
      }

      if (['1', '2', '3', '4'].includes(e.key)) {
        const optId = OPTION_KEYS[Number(e.key) - 1];
        if (
          optId &&
          currentQuestion.type !== 'short_answer' &&
          !eliminatedIds.includes(optId)
        ) {
          e.preventDefault();
          onToggleOption(optId);
        }
        return;
      }

      if (['A', 'B', 'C', 'D'].includes(upper)) {
        const optId = upper as OptionId;
        if (
          currentQuestion.type !== 'short_answer' &&
          !eliminatedIds.includes(optId)
        ) {
          e.preventDefault();
          onToggleOption(optId);
        }
        return;
      }

      if (upper === 'H') {
        e.preventDefault();
        onHint();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    disabled,
    submitted,
    isEditorOpen,
    currentQuestion,
    selectedIdsLength,
    eliminatedIds,
    onNext,
    onSubmit,
    onToggleOption,
    onOpenEditor,
    onHint,
  ]);
}

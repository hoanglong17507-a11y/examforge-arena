'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { incrementPomodoroCount } from '@/lib/db/dexie';
import { scheduleBackgroundCloudSync } from '@/lib/cloud/syncEngine';
import { soundEngine } from '@/lib/audio/soundEngine';
import { useStudyFeedbackActions } from '@/components/feedback/StudyFeedbackContext';

export const FOCUS_DURATION_SEC = 25 * 60;
export const BREAK_DURATION_SEC = 5 * 60;

interface PomodoroContextValue {
  phase: 'focus' | 'break';
  secondsLeft: number;
  isRunning: boolean;
  toggleRunning: () => void;
  switchPhase: (nextPhase: 'focus' | 'break') => void;
  resetTimer: () => void;
}

const DEFAULT_POMODORO: PomodoroContextValue = {
  phase: 'focus',
  secondsLeft: FOCUS_DURATION_SEC,
  isRunning: false,
  toggleRunning: () => {},
  switchPhase: () => {},
  resetTimer: () => {},
};

const PomodoroContext = createContext<PomodoroContextValue>(DEFAULT_POMODORO);

export function PomodoroProvider({ children }: { children: React.ReactNode }) {
  const [phase, setPhase] = useState<'focus' | 'break'>('focus');
  const [secondsLeft, setSecondsLeft] = useState(FOCUS_DURATION_SEC);
  const [isRunning, setIsRunning] = useState(false);
  const handlingCompletionRef = useRef(false);
  const { triggerCorrectFeedback } = useStudyFeedbackActions();

  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRunning]);

  useEffect(() => {
    if (!isRunning || secondsLeft > 0) {
      handlingCompletionRef.current = false;
      return;
    }
    if (handlingCompletionRef.current) return;
    handlingCompletionRef.current = true;

    setIsRunning(false);
    soundEngine.playPomodoroDone();

    if (phase === 'focus') {
      void incrementPomodoroCount().then((res) => {
        if (res.xpEarned > 0) {
          const suffix =
            res.totalPetBonusPct > 0 ? ` · 🐾 +${res.totalPetBonusPct}%` : '';
          triggerCorrectFeedback(res.xpEarned, {
            label: `+${res.xpEarned} XP (Pomodoro)${suffix}`,
          });
        }
        scheduleBackgroundCloudSync();
      });
    }

    const nextPhase = phase === 'focus' ? 'break' : 'focus';
    setPhase(nextPhase);
    setSecondsLeft(
      nextPhase === 'focus' ? FOCUS_DURATION_SEC : BREAK_DURATION_SEC
    );
  }, [isRunning, secondsLeft, phase, triggerCorrectFeedback]);

  const toggleRunning = useCallback(() => {
    soundEngine.playClick();
    setIsRunning((prev) => !prev);
  }, []);

  const switchPhase = useCallback((nextPhase: 'focus' | 'break') => {
    soundEngine.playClick();
    setIsRunning(false);
    handlingCompletionRef.current = false;
    setPhase(nextPhase);
    setSecondsLeft(
      nextPhase === 'focus' ? FOCUS_DURATION_SEC : BREAK_DURATION_SEC
    );
  }, []);

  const resetTimer = useCallback(() => {
    soundEngine.playClick();
    setIsRunning(false);
    handlingCompletionRef.current = false;
    setSecondsLeft(phase === 'focus' ? FOCUS_DURATION_SEC : BREAK_DURATION_SEC);
  }, [phase]);

  const value = useMemo<PomodoroContextValue>(
    () => ({
      phase,
      secondsLeft,
      isRunning,
      toggleRunning,
      switchPhase,
      resetTimer,
    }),
    [phase, secondsLeft, isRunning, toggleRunning, switchPhase, resetTimer]
  );

  return (
    <PomodoroContext.Provider value={value}>
      {children}
    </PomodoroContext.Provider>
  );
}

export function usePomodoro(): PomodoroContextValue {
  return useContext(PomodoroContext);
}
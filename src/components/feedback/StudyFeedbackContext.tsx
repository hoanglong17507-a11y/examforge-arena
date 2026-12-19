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

export interface XpFlightEvent {
  id: number;
  xpEarned: number;
  label?: string;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
}

interface StudyFeedbackActionsValue {
  triggerCorrectFeedback: (
    xpEarned: number,
    options?: { label?: string }
  ) => void;
  triggerWrongFeedback: () => void;
  notifyXpBadgeLanded: () => void;
  removeXpFlight: (id: number) => void;
}

interface StudyFeedbackStateValue {
  xpFlights: XpFlightEvent[];
  correctFlashKey: number;
  wrongFlashKey: number;
  screenShakeKey: number;
  xpBadgePulseKey: number;
}

const StudyFeedbackActionsContext =
  createContext<StudyFeedbackActionsValue | null>(null);
const StudyFeedbackStateContext =
  createContext<StudyFeedbackStateValue | null>(null);

const NOOP = () => {};
const DEFAULT_ACTIONS: StudyFeedbackActionsValue = {
  triggerCorrectFeedback: NOOP,
  triggerWrongFeedback: NOOP,
  notifyXpBadgeLanded: NOOP,
  removeXpFlight: NOOP,
};
const DEFAULT_STATE: StudyFeedbackStateValue = {
  xpFlights: [],
  correctFlashKey: 0,
  wrongFlashKey: 0,
  screenShakeKey: 0,
  xpBadgePulseKey: 0,
};

function findVisibleXpTarget(): { x: number; y: number } {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { x: 0, y: 0 };
  }

  const primaryNodes = document.querySelectorAll<HTMLElement>(
    '[data-xp-target="primary"]'
  );
  for (const node of primaryNodes) {
    const rect = node.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    }
  }

  const fallbackNodes = document.querySelectorAll<HTMLElement>(
    '[data-xp-target="fallback"]'
  );
  for (const node of fallbackNodes) {
    const rect = node.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    }
  }

  return { x: window.innerWidth - 110, y: 26 };
}

export function StudyFeedbackProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [xpFlights, setXpFlights] = useState<XpFlightEvent[]>([]);
  const [correctFlashKey, setCorrectFlashKey] = useState(0);
  const [wrongFlashKey, setWrongFlashKey] = useState(0);
  const [screenShakeKey, setScreenShakeKey] = useState(0);
  const [xpBadgePulseKey, setXpBadgePulseKey] = useState(0);

  const nextIdRef = useRef(1);
  const cleanupTimersRef = useRef<Map<number, number>>(new Map());

  useEffect(() => {
    const timers = cleanupTimersRef.current;
    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const removeXpFlight = useCallback((id: number) => {
    const timer = cleanupTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      cleanupTimersRef.current.delete(id);
    }
    setXpFlights((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notifyXpBadgeLanded = useCallback(() => {
    setXpBadgePulseKey((k) => k + 1);
  }, []);

  const triggerCorrectFeedback = useCallback(
    (xpEarned: number, options?: { label?: string }) => {
      setCorrectFlashKey((k) => k + 1);
      if (xpEarned <= 0 || typeof window === 'undefined') return;

      const id = nextIdRef.current++;
      const target = findVisibleXpTarget();
      const flight: XpFlightEvent = {
        id,
        xpEarned: Math.round(xpEarned),
        label: options?.label,
        startX: window.innerWidth * 0.5,
        startY: Math.min(window.innerHeight * 0.44, 380),
        targetX: target.x,
        targetY: target.y,
      };

      setXpFlights((prev) => [...prev.slice(-5), flight]);

      const safetyTimer = window.setTimeout(() => {
        cleanupTimersRef.current.delete(id);
        setXpFlights((prev) => prev.filter((item) => item.id !== id));
      }, 900);
      cleanupTimersRef.current.set(id, safetyTimer);
    },
    []
  );

  const triggerWrongFeedback = useCallback(() => {
    setWrongFlashKey((k) => k + 1);
    setScreenShakeKey((k) => k + 1);
  }, []);

  const actionsValue = useMemo<StudyFeedbackActionsValue>(
    () => ({
      triggerCorrectFeedback,
      triggerWrongFeedback,
      notifyXpBadgeLanded,
      removeXpFlight,
    }),
    [
      triggerCorrectFeedback,
      triggerWrongFeedback,
      notifyXpBadgeLanded,
      removeXpFlight,
    ]
  );

  const stateValue = useMemo<StudyFeedbackStateValue>(
    () => ({
      xpFlights,
      correctFlashKey,
      wrongFlashKey,
      screenShakeKey,
      xpBadgePulseKey,
    }),
    [
      xpFlights,
      correctFlashKey,
      wrongFlashKey,
      screenShakeKey,
      xpBadgePulseKey,
    ]
  );

  return (
    <StudyFeedbackActionsContext.Provider value={actionsValue}>
      <StudyFeedbackStateContext.Provider value={stateValue}>
        {children}
      </StudyFeedbackStateContext.Provider>
    </StudyFeedbackActionsContext.Provider>
  );
}

export function useStudyFeedbackActions(): StudyFeedbackActionsValue {
  return useContext(StudyFeedbackActionsContext) ?? DEFAULT_ACTIONS;
}

export function useStudyFeedbackState(): StudyFeedbackStateValue {
  return useContext(StudyFeedbackStateContext) ?? DEFAULT_STATE;
}

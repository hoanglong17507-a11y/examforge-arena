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

export interface ScreenFlashEvent {
  id: number;
  kind: 'correct' | 'wrong';
}

export type FeedbackDomEvent = 'shake' | 'xpLanded';

interface StudyFeedbackActionsValue {
  triggerCorrectFeedback: (
    xpEarned: number,
    options?: { label?: string }
  ) => void;
  triggerWrongFeedback: () => void;
  notifyXpBadgeLanded: () => void;
  removeXpFlight: (id: number) => void;
  clearActiveFlash: (id: number) => void;
  subscribeFeedbackEvent: (
    event: FeedbackDomEvent,
    listener: () => void
  ) => () => void;
}

interface StudyFeedbackStateValue {
  xpFlights: XpFlightEvent[];
  activeFlash: ScreenFlashEvent | null;
}

const StudyFeedbackActionsContext =
  createContext<StudyFeedbackActionsValue | null>(null);
const StudyFeedbackStateContext =
  createContext<StudyFeedbackStateValue | null>(null);

const NOOP = () => {};
const NOOP_UNSUB = () => NOOP;
const DEFAULT_ACTIONS: StudyFeedbackActionsValue = {
  triggerCorrectFeedback: NOOP,
  triggerWrongFeedback: NOOP,
  notifyXpBadgeLanded: NOOP,
  removeXpFlight: NOOP,
  clearActiveFlash: NOOP,
  subscribeFeedbackEvent: NOOP_UNSUB,
};
const DEFAULT_STATE: StudyFeedbackStateValue = {
  xpFlights: [],
  activeFlash: null,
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

const MAX_CONCURRENT_FLIGHTS = 6;

export function StudyFeedbackProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [xpFlights, setXpFlights] = useState<XpFlightEvent[]>([]);
  const [activeFlash, setActiveFlash] = useState<ScreenFlashEvent | null>(null);

  const nextIdRef = useRef(1);
  const activeFlashIdRef = useRef<number | null>(null);
  const cleanupTimersRef = useRef<Map<number, number>>(new Map());
  const flashTimerRef = useRef<number | null>(null);
  const listenersRef = useRef<Record<FeedbackDomEvent, Set<() => void>>>({
    shake: new Set(),
    xpLanded: new Set(),
  });

  useEffect(() => {
    const timers = cleanupTimersRef.current;
    const listeners = listenersRef.current;
    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
      listeners.shake.clear();
      listeners.xpLanded.clear();
    };
  }, []);

  const emitDomEvent = useCallback((event: FeedbackDomEvent) => {
    for (const listener of listenersRef.current[event]) {
      listener();
    }
  }, []);

  const subscribeFeedbackEvent = useCallback(
    (event: FeedbackDomEvent, listener: () => void) => {
      const bucket = listenersRef.current[event];
      bucket.add(listener);
      return () => {
        bucket.delete(listener);
      };
    },
    []
  );

  const showFlash = useCallback((kind: 'correct' | 'wrong') => {
    const id = nextIdRef.current++;
    activeFlashIdRef.current = id;
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    setActiveFlash({ id, kind });
    flashTimerRef.current = window.setTimeout(() => {
      if (activeFlashIdRef.current === id) {
        activeFlashIdRef.current = null;
        flashTimerRef.current = null;
      }
      setActiveFlash((prev) => (prev?.id === id ? null : prev));
    }, 420);
  }, []);

  const clearActiveFlash = useCallback((id: number) => {
    if (activeFlashIdRef.current !== id) return;
    activeFlashIdRef.current = null;
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
    setActiveFlash((prev) => (prev?.id === id ? null : prev));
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
    emitDomEvent('xpLanded');
  }, [emitDomEvent]);

  const triggerCorrectFeedback = useCallback(
    (xpEarned: number, options?: { label?: string }) => {
      showFlash('correct');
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

      setXpFlights((prev) => {
        const next = [...prev, flight];
        if (next.length <= MAX_CONCURRENT_FLIGHTS) {
          return next;
        }
        const evicted = next.slice(0, next.length - MAX_CONCURRENT_FLIGHTS);
        for (const item of evicted) {
          const oldTimer = cleanupTimersRef.current.get(item.id);
          if (oldTimer !== undefined) {
            window.clearTimeout(oldTimer);
            cleanupTimersRef.current.delete(item.id);
          }
        }
        return next.slice(next.length - MAX_CONCURRENT_FLIGHTS);
      });

      const safetyTimer = window.setTimeout(() => {
        cleanupTimersRef.current.delete(id);
        setXpFlights((prev) => prev.filter((item) => item.id !== id));
      }, 1150);
      cleanupTimersRef.current.set(id, safetyTimer);
    },
    [showFlash]
  );

  const triggerWrongFeedback = useCallback(() => {
    showFlash('wrong');
    emitDomEvent('shake');
  }, [showFlash, emitDomEvent]);

  const actionsValue = useMemo<StudyFeedbackActionsValue>(
    () => ({
      triggerCorrectFeedback,
      triggerWrongFeedback,
      notifyXpBadgeLanded,
      removeXpFlight,
      clearActiveFlash,
      subscribeFeedbackEvent,
    }),
    [
      triggerCorrectFeedback,
      triggerWrongFeedback,
      notifyXpBadgeLanded,
      removeXpFlight,
      clearActiveFlash,
      subscribeFeedbackEvent,
    ]
  );

  const stateValue = useMemo<StudyFeedbackStateValue>(
    () => ({
      xpFlights,
      activeFlash,
    }),
    [xpFlights, activeFlash]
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

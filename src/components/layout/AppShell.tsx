'use client';

import React, { useEffect, useRef } from 'react';
import { MotionConfig } from 'framer-motion';
import { TopFocusBar } from '@/components/layout/TopFocusBar';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { StudyFeedbackOverlay } from '@/components/feedback/StudyFeedbackOverlay';
import { useStudyFeedbackActions } from '@/components/feedback/StudyFeedbackContext';

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { subscribeFeedbackEvent } = useStudyFeedbackActions();
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let timer: number | null = null;
    const unsubscribe = subscribeFeedbackEvent('shake', () => {
      const el = mainRef.current;
      if (!el) return;

      el.classList.remove('examforge-shake-active');
      void el.offsetWidth;
      el.classList.add('examforge-shake-active');

      if (timer !== null) {
        window.clearTimeout(timer);
      }
      timer = window.setTimeout(() => {
        timer = null;
        el.classList.remove('examforge-shake-active');
      }, 340);
    });

    return () => {
      unsubscribe();
      if (timer !== null) {
        window.clearTimeout(timer);
      }
    };
  }, [subscribeFeedbackEvent]);

  return (
    <MotionConfig reducedMotion="user">
      <TopFocusBar />
      <main
        ref={mainRef}
        className="mx-auto w-full max-w-7xl px-3 py-5 pb-24 sm:px-5 lg:py-6 lg:pb-8"
      >
        {children}
      </main>
      <StudyFeedbackOverlay />
      <MobileBottomNav />
    </MotionConfig>
  );
}

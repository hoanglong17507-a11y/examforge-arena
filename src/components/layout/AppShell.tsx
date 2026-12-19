'use client';

import React, { useEffect, useRef } from 'react';
import { MotionConfig } from 'framer-motion';
import { TopFocusBar } from '@/components/layout/TopFocusBar';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { StudyFeedbackOverlay } from '@/components/feedback/StudyFeedbackOverlay';
import { useStudyFeedbackState } from '@/components/feedback/StudyFeedbackContext';

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { screenShakeKey } = useStudyFeedbackState();
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (screenShakeKey === 0) return;
    const el = mainRef.current;
    if (!el) return;

    el.classList.remove('examforge-shake-active');
    void el.offsetWidth;
    el.classList.add('examforge-shake-active');

    const timer = window.setTimeout(() => {
      el.classList.remove('examforge-shake-active');
    }, 340);

    return () => {
      window.clearTimeout(timer);
    };
  }, [screenShakeKey]);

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

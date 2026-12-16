'use client';

import React from 'react';
import { MotionConfig } from 'framer-motion';
import { TopFocusBar } from '@/components/layout/TopFocusBar';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  return (
    <MotionConfig reducedMotion="user">
      <TopFocusBar />
      <main className="mx-auto w-full max-w-7xl px-3 py-5 pb-24 sm:px-5 lg:py-6 lg:pb-8">
        {children}
      </main>
      <MobileBottomNav />
    </MotionConfig>
  );
}

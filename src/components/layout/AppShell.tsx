'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { TopFocusBar } from '@/components/layout/TopFocusBar';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const isDesignLab = pathname.startsWith('/design-lab');

  if (isDesignLab) {
    return <>{children}</>;
  }

  return (
    <>
      <TopFocusBar />
      <main className="mx-auto w-full max-w-7xl px-3 py-5 pb-24 sm:px-5 md:py-6 md:pb-8">
        {children}
      </main>
      <MobileBottomNav />
    </>
  );
}

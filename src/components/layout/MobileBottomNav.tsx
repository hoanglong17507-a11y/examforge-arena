'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  LayoutDashboard,
  ShieldAlert,
  Skull,
  Swords,
} from 'lucide-react';
import { soundEngine } from '@/lib/audio/soundEngine';

const MOBILE_TABS = [
  { href: '/', label: 'Tổng quan', icon: LayoutDashboard },
  { href: '/library', label: 'Thư viện', icon: BookOpen },
  { href: '/lobby', label: 'Sảnh Đấu', icon: Swords },
  { href: '/boss', label: 'Đấu Trùm', icon: Skull },
  { href: '/vault', label: 'Lỗi Sai', icon: ShieldAlert },
];

export function MobileBottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Điều hướng di động"
      data-testid="mobile-bottom-nav"
      className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-arena-border bg-arena-canvas/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="grid grid-cols-5">
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive =
            tab.href === '/'
              ? pathname === '/'
              : pathname.startsWith(tab.href);

          return (
            <Link
              key={tab.href}
              href={tab.href}
              onClick={() => soundEngine.playClick()}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[10px] font-bold transition-colors ${
                isActive
                  ? 'text-arena-emerald'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon
                className={`h-5 w-5 ${
                  isActive ? 'text-arena-emerald' : 'text-slate-400'
                }`}
              />
              <span className="truncate">{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

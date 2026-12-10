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
      className="no-print fixed inset-x-0 bottom-0 z-40 border-t-2 border-[#18181B] bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="grid grid-cols-5 px-1 py-1">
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
              className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[10px] font-black transition ${
                isActive
                  ? 'border-2 border-[#18181B] bg-[#10B981] text-[#18181B] shadow-tactile-sm'
                  : 'border-2 border-transparent text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              <Icon
                className={`h-4 w-4 ${
                  isActive ? 'text-[#18181B]' : 'text-[#52525B]'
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

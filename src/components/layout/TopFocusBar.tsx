'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  FileText,
  Flame,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Skull,
  Sparkles,
  Swords,
  Timer,
  Volume2,
  VolumeX,
  Waves,
  Zap,
} from 'lucide-react';
import { db, incrementPomodoroCount } from '@/lib/db/dexie';
import { scheduleBackgroundCloudSync } from '@/lib/cloud/syncEngine';
import { useSafeLiveQuery } from '@/lib/db/hooks';
import { soundEngine } from '@/lib/audio/soundEngine';
import {
  formatCompactXp,
  getEffectiveSpendableXp,
} from '@/lib/engine/petEconomy';
import { useArena } from '@/components/providers/ArenaProvider';
import { useStudyFeedbackActions } from '@/components/feedback/StudyFeedbackContext';

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/library', label: 'Thư viện', icon: BookOpen },
  { href: '/lobby', label: 'Sảnh Đấu', icon: Swords },
  { href: '/boss', label: 'Đấu Trùm', icon: Skull },
  { href: '/vault', label: 'Kho Lỗi Sai', icon: ShieldAlert },
  { href: '/shop', label: 'Pet', icon: Sparkles },
];

const FOCUS_DURATION_SEC = 25 * 60;
const BREAK_DURATION_SEC = 5 * 60;

function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function TopFocusBar() {
  const pathname = usePathname();
  const {
    hasApiKey,
    activeProvider,
    openSettingsModal,
    isMuted,
    toggleMute,
    isBrownNoiseOn,
    toggleBrownNoise,
    cloudSyncState,
    cloudUserEmail,
    triggerCloudSync,
  } = useArena();

  const userStats = useSafeLiveQuery(
    () => db.userStats.get('singleton'),
    [],
    undefined
  );
  const { subscribeFeedbackEvent } = useStudyFeedbackActions();
  const desktopXpRef = useRef<HTMLAnchorElement | null>(null);
  const mobileXpRef = useRef<HTMLAnchorElement | null>(null);
  const desktopPetFallbackRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    let timer: number | null = null;
    const unsubscribe = subscribeFeedbackEvent('xpLanded', () => {
      const targets = [
        desktopXpRef.current,
        mobileXpRef.current,
        desktopPetFallbackRef.current,
      ].filter((el): el is HTMLAnchorElement => Boolean(el));

      for (const el of targets) {
        el.classList.remove('examforge-xp-pop-active');
        void el.offsetWidth;
        el.classList.add('examforge-xp-pop-active');
      }

      if (timer !== null) {
        window.clearTimeout(timer);
      }
      timer = window.setTimeout(() => {
        timer = null;
        for (const el of targets) {
          el.classList.remove('examforge-xp-pop-active');
        }
      }, 260);
    });

    return () => {
      unsubscribe();
      if (timer !== null) {
        window.clearTimeout(timer);
      }
    };
  }, [subscribeFeedbackEvent]);

  const spendableXp = getEffectiveSpendableXp(userStats);

  const [pomodoroPhase, setPomodoroPhase] = useState<'focus' | 'break'>(
    'focus'
  );
  const [secondsLeft, setSecondsLeft] = useState(FOCUS_DURATION_SEC);
  const [isRunning, setIsRunning] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);

  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isRunning]);

  useEffect(() => {
    if (!isRunning || secondsLeft > 0) return;
    setIsRunning(false);
    soundEngine.playPomodoroDone();
    if (pomodoroPhase === 'focus') {
      void incrementPomodoroCount().then(() => {
        scheduleBackgroundCloudSync();
      });
    }
    const nextPhase = pomodoroPhase === 'focus' ? 'break' : 'focus';
    setPomodoroPhase(nextPhase);
    setSecondsLeft(
      nextPhase === 'focus' ? FOCUS_DURATION_SEC : BREAK_DURATION_SEC
    );
  }, [isRunning, secondsLeft, pomodoroPhase]);

  const switchPhase = (phase: 'focus' | 'break') => {
    soundEngine.playClick();
    setIsRunning(false);
    setPomodoroPhase(phase);
    setSecondsLeft(phase === 'focus' ? FOCUS_DURATION_SEC : BREAK_DURATION_SEC);
  };

  const resetTimer = () => {
    soundEngine.playClick();
    setIsRunning(false);
    setSecondsLeft(
      pomodoroPhase === 'focus' ? FOCUS_DURATION_SEC : BREAK_DURATION_SEC
    );
  };

  const cloudLabel =
    cloudSyncState === 'syncing'
      ? 'Đang đồng bộ...'
      : cloudSyncState === 'synced'
        ? 'Đã đồng bộ'
        : cloudSyncState === 'error'
          ? 'Lỗi đồng bộ'
          : 'Local-First';

  return (
    <header className="no-print sticky top-0 z-40 border-b-2 border-[#18181B] bg-white">
      {/* Desktop Header (>= lg) */}
      <div className="mx-auto hidden max-w-7xl items-center justify-between gap-2 px-3 py-2 lg:flex 2xl:max-w-[1520px] 2xl:px-4">
        <div className="flex shrink-0 items-center gap-1.5 lg:gap-2">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 pr-1 text-[#18181B]"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#F59E0B] shadow-tactile-sm">
              <Zap className="h-4 w-4 text-[#18181B]" />
            </div>
            <div className="hidden leading-tight 2xl:block">
              <span className="block text-sm font-black tracking-tight text-[#18181B]">
                ExamForge
              </span>
              <span className="hidden text-[10px] font-black uppercase tracking-widest text-[#2563EB] 2xl:block">
                Arena
              </span>
            </div>
          </Link>

          <nav aria-label="Điều hướng chính" className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  ref={item.href === '/shop' ? desktopPetFallbackRef : undefined}
                  data-xp-target={item.href === '/shop' ? 'fallback' : undefined}
                  href={item.href}
                  onClick={() => soundEngine.playClick()}
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border-2 px-2 py-1 text-xs font-extrabold transition 2xl:gap-1 2xl:px-2.5 2xl:py-1.5 ${
                    isActive
                      ? 'border-[#18181B] bg-[#2563EB] text-white shadow-tactile-sm'
                      : 'border-transparent text-[#18181B] hover:border-[#18181B] hover:bg-[#FFFDF7]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <Link
              href="/cheatsheet"
              onClick={() => soundEngine.playClick()}
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border-2 px-2 py-1 text-xs font-extrabold transition 2xl:px-2.5 2xl:py-1.5 ${
                pathname.startsWith('/cheatsheet')
                  ? 'border-[#18181B] bg-[#10B981] text-[#18181B] shadow-tactile-sm'
                  : 'border-transparent text-[#18181B] hover:border-[#18181B] hover:bg-[#FFFDF7]'
              }`}
            >
              <FileText className="h-3.5 w-3.5 shrink-0" />
              <span>Tờ A4</span>
            </Link>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Pomodoro 25/5 */}
          <div className="flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] px-2 py-1">
            <button
              type="button"
              onClick={() =>
                switchPhase(pomodoroPhase === 'focus' ? 'break' : 'focus')
              }
              title="Chuyển chế độ Focus 25m / Nghỉ 5m"
              className={`hidden rounded-lg border border-[#18181B] px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider xl:inline-block ${
                pomodoroPhase === 'focus'
                  ? 'bg-[#FFE4E6] text-[#BE123C]'
                  : 'bg-[#D1FAE5] text-[#065F46]'
              }`}
            >
              {pomodoroPhase === 'focus' ? '25m' : '5m'}
            </button>
            <span
              data-testid="pomodoro-clock"
              className="min-w-[46px] text-center font-mono text-xs font-black text-[#18181B]"
            >
              {formatTimer(secondsLeft)}
            </span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setIsRunning((prev) => !prev);
              }}
              aria-label={isRunning ? 'Tạm dừng Pomodoro' : 'Bắt đầu Pomodoro'}
              className="rounded-md p-1 text-[#18181B] hover:bg-[#F4F4F5]"
            >
              {isRunning ? (
                <Pause className="h-3.5 w-3.5 text-[#D97706]" />
              ) : (
                <Play className="h-3.5 w-3.5 text-[#059669]" />
              )}
            </button>
            <button
              type="button"
              onClick={resetTimer}
              aria-label="Đặt lại Pomodoro"
              className="rounded-md p-1 text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#18181B]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Brown Noise */}
          <button
            type="button"
            onClick={toggleBrownNoise}
            aria-pressed={isBrownNoiseOn}
            title="Phát tiếng ồn nâu tập trung (Web Audio API)"
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-[#18181B] px-2.5 py-1.5 text-xs font-extrabold transition active:translate-x-[1px] active:translate-y-[1px] ${
              isBrownNoiseOn
                ? 'bg-[#D1FAE5] text-[#065F46] shadow-tactile-sm'
                : 'bg-white text-[#18181B] hover:bg-[#F4F4F5]'
            }`}
          >
            <Waves className="h-3.5 w-3.5" />
            <span className="hidden min-[1600px]:inline">Brown Noise</span>
          </button>

          {/* XP Badge (links to Pet Shop) */}
          <Link
            ref={desktopXpRef}
            href="/shop"
            data-xp-target="primary"
            data-testid="desktop-xp-badge"
            title={`XP mua sắm: ${spendableXp.toLocaleString('vi-VN')} XP · Tổng thành tích: ${(userStats?.totalXp ?? 0).toLocaleString('vi-VN')} XP`}
            className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-[#18181B] bg-[#FEF9C3] px-3 py-1 text-xs font-black text-[#854D0E] transition hover:brightness-95 xl:inline-flex"
          >
            <Flame className="h-3.5 w-3.5 fill-current text-[#EA580C]" />
            <span>{formatCompactXp(spendableXp)} XP</span>
          </Link>

          {/* Cloud Sync Pill */}
          <button
            type="button"
            onClick={() => {
              if (cloudUserEmail) {
                void triggerCloudSync();
              } else {
                openSettingsModal('cloud');
              }
            }}
            title={
              cloudUserEmail
                ? `${cloudLabel} (${cloudUserEmail}) · Bấm để đồng bộ ngay`
                : 'Cấu hình đồng bộ đám mây Supabase'
            }
            data-testid="cloud-sync-pill"
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-[#18181B] px-2.5 py-1.5 text-xs font-extrabold transition ${
              cloudSyncState === 'synced'
                ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                : 'bg-white text-[#18181B] hover:bg-[#F4F4F5]'
            }`}
          >
            {cloudSyncState === 'syncing' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB]" />
            ) : cloudUserEmail ? (
              <Cloud className="h-3.5 w-3.5 text-[#2563EB]" />
            ) : (
              <CloudOff className="h-3.5 w-3.5 text-[#52525B]" />
            )}
            <span className="hidden 2xl:inline">{cloudLabel}</span>
          </button>

          {/* Global Mute */}
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            title={isMuted ? 'Đang tắt tiếng' : 'Đang bật tiếng'}
            className={`rounded-xl border-2 border-[#18181B] p-1.5 transition ${
              isMuted
                ? 'bg-[#FFE4E6] text-[#BE123C]'
                : 'bg-white text-[#18181B] hover:bg-[#F4F4F5]'
            }`}
          >
            {isMuted ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>

          {/* API Key / Backup Trigger */}
          <button
            type="button"
            onClick={() => openSettingsModal('api')}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-[#18181B] px-2.5 py-1 text-xs font-black shadow-tactile-sm transition active:translate-x-[1px] active:translate-y-[1px] active:shadow-none ${
              hasApiKey
                ? 'bg-[#10B981] text-[#18181B] hover:brightness-105'
                : 'bg-[#FFBE0B] text-[#18181B] hover:brightness-105'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span className="hidden 2xl:inline">
              {hasApiKey
                ? activeProvider.kind === 'gemini_native'
                  ? 'Gemini Ready'
                  : 'AI Ready'
                : 'Demo Mode'}
            </span>
            <span className="2xl:hidden">{hasApiKey ? 'AI' : 'Demo'}</span>
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Slim 1-Row Header (< lg) */}
      <div className="flex items-center justify-between gap-1.5 px-2.5 py-2 sm:gap-2 sm:px-3 lg:hidden">
        <Link
          href="/"
          aria-label="ExamForge Arena — Trang chủ"
          className="flex shrink-0 items-center gap-2 text-[#18181B]"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#F59E0B] shadow-tactile-sm">
            <Zap className="h-4 w-4 text-[#18181B]" />
          </div>
          <span className="hidden text-sm font-black tracking-tight text-[#18181B] min-[420px]:inline">
            ExamForge
          </span>
        </Link>

        <div className="flex min-w-0 items-center gap-1 sm:gap-1.5">
          <Link
            ref={mobileXpRef}
            href="/shop"
            data-xp-target="primary"
            data-testid="mobile-xp-badge"
            aria-label="Cửa hàng Pet & XP"
            title={`XP mua sắm: ${spendableXp.toLocaleString('vi-VN')} XP · Tổng thành tích: ${(userStats?.totalXp ?? 0).toLocaleString('vi-VN')} XP`}
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border-2 border-[#18181B] px-2 py-1 text-[11px] font-black transition ${
              pathname.startsWith('/shop')
                ? 'bg-[#FFBE0B] text-[#18181B] shadow-tactile-sm'
                : 'bg-[#FEF9C3] text-[#854D0E]'
            }`}
          >
            <Flame className="h-3.5 w-3.5 shrink-0 fill-current text-[#EA580C]" />
            <span className="font-mono">{formatCompactXp(spendableXp)}</span>
          </Link>

          <button
            type="button"
            onClick={() =>
              cloudUserEmail ? void triggerCloudSync() : openSettingsModal('cloud')
            }
            aria-label={cloudLabel}
            className="shrink-0 rounded-lg border-2 border-[#18181B] bg-white p-1.5 text-[#18181B]"
          >
            {cloudSyncState === 'syncing' ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
            ) : cloudUserEmail ? (
              <Cloud className="h-4 w-4 text-[#2563EB]" />
            ) : (
              <CloudOff className="h-4 w-4 text-[#52525B]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileToolsOpen((prev) => !prev)}
            data-testid="mobile-focus-drawer-toggle"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border-2 border-[#18181B] bg-[#FFFDF7] px-2 py-1 text-[11px] font-black text-[#18181B]"
          >
            <Timer className="h-3.5 w-3.5 text-[#059669]" />
            <span className="font-mono">{formatTimer(secondsLeft)}</span>
            {mobileToolsOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => openSettingsModal('api')}
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border-2 border-[#18181B] px-2 py-1 text-[11px] font-black ${
              hasApiKey
                ? 'bg-[#10B981] text-[#18181B]'
                : 'bg-[#FFBE0B] text-[#18181B]'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5 shrink-0" />
            <span>{hasApiKey ? 'AI' : 'Demo'}</span>
          </button>
        </div>
      </div>

      {/* Mobile Slide-Down Focus Drawer */}
      {mobileToolsOpen ? (
        <div
          data-testid="mobile-focus-drawer"
          className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#18181B] bg-[#FFFDF7] px-3 py-2.5 lg:hidden"
        >
          <div className="flex items-center gap-1 rounded-lg border-2 border-[#18181B] bg-white px-2 py-1">
            <button
              type="button"
              onClick={() =>
                switchPhase(pomodoroPhase === 'focus' ? 'break' : 'focus')
              }
              className="rounded border border-[#18181B] bg-[#FFE4E6] px-1.5 py-0.5 text-[10px] font-black text-[#BE123C]"
            >
              {pomodoroPhase === 'focus' ? '25m' : '5m'}
            </button>
            <button
              type="button"
              onClick={() => setIsRunning((p) => !p)}
              className="p-1 text-[#059669]"
            >
              {isRunning ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={resetTimer}
              className="p-1 text-[#52525B]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={toggleBrownNoise}
            className={`inline-flex items-center gap-1 rounded-lg border-2 border-[#18181B] px-2.5 py-1 text-[11px] font-extrabold ${
              isBrownNoiseOn
                ? 'bg-[#D1FAE5] text-[#065F46]'
                : 'bg-white text-[#18181B]'
            }`}
          >
            <Waves className="h-3.5 w-3.5" />
            Noise
          </button>

          <button
            type="button"
            onClick={toggleMute}
            className="inline-flex items-center gap-1 rounded-lg border-2 border-[#18181B] bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#18181B]"
          >
            {isMuted ? (
              <VolumeX className="h-3.5 w-3.5 text-[#E11D48]" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-[#2563EB]" />
            )}
            {isMuted ? 'Tắt' : 'Âm'}
          </button>

          <Link
            href="/cheatsheet"
            onClick={() => setMobileToolsOpen(false)}
            className="inline-flex items-center gap-1 rounded-lg border-2 border-[#18181B] bg-[#D1FAE5] px-2.5 py-1 text-[11px] font-extrabold text-[#065F46]"
          >
            <FileText className="h-3.5 w-3.5" />
            Tờ A4
          </Link>

          <Link
            href="/shop"
            onClick={() => setMobileToolsOpen(false)}
            className="inline-flex items-center gap-1 rounded-full border-2 border-[#18181B] bg-[#FEF9C3] px-2 py-0.5 font-mono text-[11px] font-black text-[#854D0E]"
          >
            <Flame className="h-3.5 w-3.5 fill-current text-[#EA580C]" />
            {getEffectiveSpendableXp(userStats).toLocaleString('vi-VN')} XP
          </Link>
        </div>
      ) : null}
    </header>
  );
}

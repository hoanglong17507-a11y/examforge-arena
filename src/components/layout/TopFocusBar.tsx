'use client';

import React, { useEffect, useState } from 'react';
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
} from 'lucide-react';
import { db, incrementPomodoroCount } from '@/lib/db/dexie';
import { useSafeLiveQuery } from '@/lib/db/hooks';
import { soundEngine } from '@/lib/audio/soundEngine';
import { useArena } from '@/components/providers/ArenaProvider';

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/library', label: 'Thư viện', icon: BookOpen },
  { href: '/lobby', label: 'Sảnh Đấu', icon: Swords },
  { href: '/boss', label: 'Đấu Trùm', icon: Skull },
  { href: '/vault', label: 'Kho Lỗi Sai', icon: ShieldAlert },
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

  const [pomodoroPhase, setPomodoroPhase] = useState<'focus' | 'break'>(
    'focus'
  );
  const [secondsLeft, setSecondsLeft] = useState(FOCUS_DURATION_SEC);
  const [isRunning, setIsRunning] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);

  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsRunning(false);
          soundEngine.playPomodoroDone();
          if (pomodoroPhase === 'focus') {
            void incrementPomodoroCount();
          }
          const nextPhase = pomodoroPhase === 'focus' ? 'break' : 'focus';
          setPomodoroPhase(nextPhase);
          return nextPhase === 'focus' ? FOCUS_DURATION_SEC : BREAK_DURATION_SEC;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isRunning, pomodoroPhase]);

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
        ? 'Đã đồng bộ đám mây'
        : cloudSyncState === 'error'
          ? 'Lỗi đồng bộ'
          : 'Local-First';

  return (
    <header className="no-print sticky top-0 z-40 border-b border-arena-border bg-arena-canvas/95 backdrop-blur-md">
      {/* Desktop Header (>= md) */}
      <div className="mx-auto hidden max-w-7xl items-center justify-between gap-2 px-4 py-2 md:flex">
        <div className="flex min-w-0 items-center gap-2 lg:gap-3">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 rounded-xl pr-1 text-white"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-arena-coral via-arena-fire to-arena-amber shadow-md">
              <Sparkles className="h-4 w-4 text-arena-canvas" />
            </div>
            <div className="leading-tight">
              <span className="block text-sm font-extrabold tracking-tight text-white">
                ExamForge
              </span>
              <span className="block text-[10px] font-bold uppercase tracking-widest text-arena-emerald">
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
                  href={item.href}
                  onClick={() => soundEngine.playClick()}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors lg:px-2.5 ${
                    isActive
                      ? 'bg-arena-electric text-white shadow-sm'
                      : 'text-slate-300 hover:bg-arena-elevated hover:text-white'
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
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors lg:px-2.5 ${
                pathname.startsWith('/cheatsheet')
                  ? 'bg-arena-emerald text-arena-canvas'
                  : 'text-slate-300 hover:bg-arena-elevated hover:text-white'
              }`}
            >
              <FileText className="h-3.5 w-3.5 shrink-0" />
              <span>Tờ A4</span>
            </Link>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 lg:gap-2">
          {/* Pomodoro 25/5 */}
          <div className="flex items-center gap-1 rounded-xl border border-arena-border bg-arena-surface px-2 py-1">
            <button
              type="button"
              onClick={() =>
                switchPhase(pomodoroPhase === 'focus' ? 'break' : 'focus')
              }
              title="Chuyển chế độ Focus 25m / Nghỉ 5m"
              className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                pomodoroPhase === 'focus'
                  ? 'bg-arena-coral/20 text-arena-coral'
                  : 'bg-arena-emerald/20 text-arena-emerald'
              }`}
            >
              {pomodoroPhase === 'focus' ? '25m' : '5m'}
            </button>
            <span
              data-testid="pomodoro-clock"
              className="min-w-[46px] text-center font-mono text-xs font-bold text-white"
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
              className="rounded-md p-1 text-slate-300 hover:bg-arena-elevated hover:text-white"
            >
              {isRunning ? (
                <Pause className="h-3.5 w-3.5 text-arena-amber" />
              ) : (
                <Play className="h-3.5 w-3.5 text-arena-emerald" />
              )}
            </button>
            <button
              type="button"
              onClick={resetTimer}
              aria-label="Đặt lại Pomodoro"
              className="rounded-md p-1 text-slate-400 hover:bg-arena-elevated hover:text-white"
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
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
              isBrownNoiseOn
                ? 'border-arena-emerald/60 bg-arena-emerald/15 text-arena-emerald'
                : 'border-arena-border bg-arena-surface text-slate-300 hover:bg-arena-elevated'
            }`}
          >
            <Waves className="h-3.5 w-3.5" />
            <span className="hidden 2xl:inline">Brown Noise</span>
          </button>

          {/* XP Badge */}
          <div
            title="Tổng điểm XP tích lũy"
            className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-bold text-amber-300 xl:inline-flex"
          >
            <Flame className="h-3.5 w-3.5 text-arena-fire" />
            <span>{userStats?.totalXp ?? 0} XP</span>
          </div>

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
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
              cloudSyncState === 'synced'
                ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                : 'border-arena-border bg-arena-surface text-slate-300 hover:bg-arena-elevated'
            }`}
          >
            {cloudSyncState === 'syncing' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-300" />
            ) : cloudUserEmail ? (
              <Cloud className="h-3.5 w-3.5 text-sky-300" />
            ) : (
              <CloudOff className="h-3.5 w-3.5 text-slate-400" />
            )}
            <span className="hidden 2xl:inline">{cloudLabel}</span>
          </button>

          {/* Global Mute */}
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            title={isMuted ? 'Đang tắt tiếng' : 'Đang bật tiếng'}
            className={`rounded-xl border p-1.5 transition ${
              isMuted
                ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                : 'border-arena-border bg-arena-surface text-slate-300 hover:bg-arena-elevated hover:text-white'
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
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
              hasApiKey
                ? 'border-arena-emerald/50 bg-arena-emerald/15 text-arena-emerald'
                : 'border-arena-amber/40 bg-arena-amber/10 text-arena-amber hover:bg-arena-amber/20'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>{hasApiKey ? 'Gemini Ready' : 'Demo Mode'}</span>
          </button>
        </div>
      </div>

      {/* Mobile Slim 1-Row Header (< md) */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 md:hidden">
        <Link href="/" className="flex items-center gap-2 text-white">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-arena-coral via-arena-fire to-arena-amber">
            <Sparkles className="h-3.5 w-3.5 text-arena-canvas" />
          </div>
          <span className="text-sm font-extrabold tracking-tight text-white">
            ExamForge
          </span>
        </Link>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              cloudUserEmail ? void triggerCloudSync() : openSettingsModal('cloud')
            }
            aria-label={cloudLabel}
            className="rounded-lg border border-arena-border bg-arena-surface p-1.5 text-slate-300"
          >
            {cloudSyncState === 'syncing' ? (
              <Loader2 className="h-4 w-4 animate-spin text-sky-300" />
            ) : cloudUserEmail ? (
              <Cloud className="h-4 w-4 text-sky-300" />
            ) : (
              <CloudOff className="h-4 w-4 text-slate-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileToolsOpen((prev) => !prev)}
            data-testid="mobile-focus-drawer-toggle"
            className="inline-flex items-center gap-1 rounded-lg border border-arena-border bg-arena-surface px-2 py-1 text-[11px] font-bold text-slate-200"
          >
            <Timer className="h-3.5 w-3.5 text-arena-emerald" />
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
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold ${
              hasApiKey
                ? 'border-arena-emerald/50 bg-arena-emerald/15 text-arena-emerald'
                : 'border-arena-amber/40 bg-arena-amber/10 text-arena-amber'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>{hasApiKey ? 'AI' : 'Demo'}</span>
          </button>
        </div>
      </div>

      {/* Mobile Slide-Down Focus Drawer */}
      {mobileToolsOpen ? (
        <div
          data-testid="mobile-focus-drawer"
          className="flex flex-wrap items-center justify-between gap-2 border-t border-arena-border bg-arena-surface/95 px-3 py-2.5 md:hidden"
        >
          <div className="flex items-center gap-1 rounded-lg border border-arena-border bg-arena-canvas px-2 py-1">
            <button
              type="button"
              onClick={() =>
                switchPhase(pomodoroPhase === 'focus' ? 'break' : 'focus')
              }
              className="rounded bg-arena-coral/20 px-1.5 py-0.5 text-[10px] font-bold text-arena-coral"
            >
              {pomodoroPhase === 'focus' ? '25m' : '5m'}
            </button>
            <button
              type="button"
              onClick={() => setIsRunning((p) => !p)}
              className="p-1 text-arena-emerald"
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
              className="p-1 text-slate-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={toggleBrownNoise}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
              isBrownNoiseOn
                ? 'border-arena-emerald/60 bg-arena-emerald/15 text-arena-emerald'
                : 'border-arena-border bg-arena-canvas text-slate-300'
            }`}
          >
            <Waves className="h-3.5 w-3.5" />
            Noise
          </button>

          <button
            type="button"
            onClick={toggleMute}
            className="inline-flex items-center gap-1 rounded-lg border border-arena-border bg-arena-canvas px-2.5 py-1 text-[11px] font-bold text-slate-200"
          >
            {isMuted ? (
              <VolumeX className="h-3.5 w-3.5 text-rose-300" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-sky-300" />
            )}
            {isMuted ? 'Tắt' : 'Âm'}
          </button>

          <Link
            href="/cheatsheet"
            onClick={() => setMobileToolsOpen(false)}
            className="inline-flex items-center gap-1 rounded-lg border border-arena-emerald/45 bg-arena-emerald/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200"
          >
            <FileText className="h-3.5 w-3.5" />
            Tờ A4
          </Link>

          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-amber-300">
            <Flame className="h-3.5 w-3.5 text-arena-fire" />
            {userStats?.totalXp ?? 0} XP
          </span>
        </div>
      ) : null}
    </header>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import { Cloud, CloudOff, LogOut, Mail, RefreshCw } from 'lucide-react';
import { isSupabaseConfigured } from '@/lib/cloud/supabaseClient';
import {
  getCurrentCloudUser,
  sendMagicLink,
  signInWithPassword,
  signOutCloud,
  signUpWithPassword,
  syncAllWithSupabase,
} from '@/lib/cloud/syncEngine';
import { soundEngine } from '@/lib/audio/soundEngine';
import { useArena } from '@/components/providers/ArenaProvider';
import type { SettingsStatusMessage } from '@/components/layout/settings/ApiProviderTab';

interface CloudSyncTabProps {
  isOpen: boolean;
  busy: boolean;
  setBusy: React.Dispatch<React.SetStateAction<boolean>>;
  onStatusMessage: (msg: SettingsStatusMessage | null) => void;
}

export function CloudSyncTab({
  isOpen,
  busy,
  setBusy,
  onStatusMessage,
}: CloudSyncTabProps) {
  const { setCloudAuthState } = useArena();
  const supabaseReady = isSupabaseConfigured();
  const [cloudEmail, setCloudEmail] = useState('');
  const [cloudPassword, setCloudPassword] = useState('');
  const [connectedUserEmail, setConnectedUserEmail] = useState<string | null>(
    null
  );
  const [connectedUserId, setConnectedUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !supabaseReady) return;
    void getCurrentCloudUser().then((user) => {
      setConnectedUserEmail(user?.email ?? null);
      setConnectedUserId(user?.id ?? null);
    });
  }, [isOpen, supabaseReady]);

  if (!supabaseReady) {
    return (
      <div className="space-y-4">
        <div
          data-testid="cloud-local-fallback-card"
          className="space-y-3 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4 text-xs text-[#18181B]"
        >
          <div className="flex items-center gap-2 text-sm font-black text-[#18181B]">
            <CloudOff className="h-4 w-4 text-[#D97706]" />
            Chế độ Local-First (Chưa gắn biến môi trường Supabase)
          </div>
          <p className="leading-relaxed text-[#3F3F46]">
            Ứng dụng vẫn hoạt động 100% bình thường trên trình duyệt với{' '}
            <code className="rounded bg-[#EFF6FF] px-1 font-mono font-bold text-[#1D4ED8]">
              IndexedDB
            </code>
            . Để bật đồng bộ tự động giữa Laptop &amp; Điện thoại qua Supabase
            miễn phí:
          </p>
          <ol className="list-decimal space-y-1 pl-4 text-[#3F3F46]">
            <li>
              Chạy tệp{' '}
              <code className="rounded bg-[#ECFDF5] px-1 font-mono font-bold text-[#065F46]">
                supabase/schema.sql
              </code>{' '}
              trong Supabase SQL Editor.
            </li>
            <li>
              Thêm{' '}
              <code className="rounded bg-[#EFF6FF] px-1 font-mono font-bold text-[#1D4ED8]">
                NEXT_PUBLIC_SUPABASE_URL
              </code>{' '}
              và{' '}
              <code className="rounded bg-[#EFF6FF] px-1 font-mono font-bold text-[#1D4ED8]">
                NEXT_PUBLIC_SUPABASE_ANON_KEY
              </code>{' '}
              vào <code className="font-mono font-bold">.env.local</code> hoặc
              Vercel.
            </li>
          </ol>
          <p className="text-[11px] font-medium text-[#52525B]">
            Xem hướng dẫn chi tiết từng bước trong tệp{' '}
            <code className="font-mono font-bold text-[#18181B]">
              DEPLOY_GUIDE.md
            </code>
            .
          </p>
        </div>
      </div>
    );
  }

  if (connectedUserId) {
    return (
      <div className="space-y-4">
        <div className="space-y-3 rounded-2xl border-2 border-[#18181B] bg-[#EFF6FF] p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-black text-[#18181B]">
              <Cloud className="h-4 w-4 text-[#2563EB]" />
              Đã kết nối: {connectedUserEmail}
            </div>
            <button
              type="button"
              onClick={async () => {
                await signOutCloud();
                setConnectedUserEmail(null);
                setConnectedUserId(null);
                setCloudAuthState(null, 'local', null);
                onStatusMessage({
                  type: 'success',
                  text: 'Đã đăng xuất khỏi tài khoản đồng bộ đám mây.',
                });
              }}
              className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#FFE4E6] px-2.5 py-1 text-xs font-black text-[#BE123C]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Đăng xuất
            </button>
          </div>

          <p className="font-medium text-[#3F3F46]">
            Mọi tài liệu PDF, câu hỏi sửa tay và lịch sử ôn tập sẽ tự đồng bộ
            hai chiều theo mốc thời gian{' '}
            <code className="font-mono font-bold text-[#18181B]">
              updated_at
            </code>{' '}
            mới nhất. API Key AI luôn giữ riêng trên từng thiết bị.
          </p>

          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              onStatusMessage(null);
              try {
                const res = await syncAllWithSupabase(connectedUserId);
                soundEngine.playCorrect(2);
                setCloudAuthState(connectedUserEmail, 'synced', res.syncedAt);
                onStatusMessage({
                  type: 'success',
                  text: `Đồng bộ hoàn tất! Đã đẩy ${res.pushedCount} mục, tải về ${res.pulledCount} mục.`,
                });
              } catch (err) {
                soundEngine.playWrong();
                onStatusMessage({
                  type: 'error',
                  text:
                    err instanceof Error ? err.message : 'Đồng bộ thất bại.',
                });
              } finally {
                setBusy(false);
              }
            }}
            className="inline-flex items-center gap-2 rounded-xl border-2 border-[#18181B] bg-[#2563EB] px-4 py-2 text-xs font-black text-white shadow-tactile transition active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-50"
          >
            <RefreshCw className="h-4 w-4" />
            Đồng bộ ngay
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4 text-xs">
        <div className="flex items-center gap-2 text-sm font-black text-[#18181B]">
          <Cloud className="h-4 w-4 text-[#2563EB]" />
          Đăng nhập để đồng bộ Laptop ↔ Điện thoại
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <input
            type="email"
            value={cloudEmail}
            onChange={(e) => setCloudEmail(e.target.value)}
            placeholder="Email của bạn..."
            className="rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs text-[#18181B]"
          />
          <input
            type="password"
            value={cloudPassword}
            onChange={(e) => setCloudPassword(e.target.value)}
            placeholder="Mật khẩu (tối thiểu 6 ký tự)..."
            className="rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs text-[#18181B]"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || !cloudEmail.trim() || !cloudPassword}
            onClick={async () => {
              setBusy(true);
              onStatusMessage(null);
              try {
                const user = await signInWithPassword(
                  cloudEmail,
                  cloudPassword
                );
                const resolvedEmail = user.email ?? cloudEmail;
                setConnectedUserEmail(resolvedEmail);
                setConnectedUserId(user.id);
                const res = await syncAllWithSupabase(user.id);
                setCloudAuthState(resolvedEmail, 'synced', res.syncedAt);
                onStatusMessage({
                  type: 'success',
                  text: `Đăng nhập & đồng bộ thành công (đẩy ${res.pushedCount}, tải ${res.pulledCount} mục).`,
                });
              } catch (err) {
                onStatusMessage({
                  type: 'error',
                  text:
                    err instanceof Error ? err.message : 'Đăng nhập thất bại.',
                });
              } finally {
                setBusy(false);
              }
            }}
            className="rounded-xl border-2 border-[#18181B] bg-[#2563EB] px-4 py-2 font-black text-white shadow-tactile-sm disabled:opacity-50"
          >
            Đăng nhập
          </button>

          <button
            type="button"
            disabled={busy || !cloudEmail.trim() || cloudPassword.length < 6}
            onClick={async () => {
              setBusy(true);
              onStatusMessage(null);
              try {
                const res = await signUpWithPassword(cloudEmail, cloudPassword);
                if (res.user && !res.needsEmailConfirm) {
                  const resolvedEmail = res.user.email ?? cloudEmail;
                  setConnectedUserEmail(resolvedEmail);
                  setConnectedUserId(res.user.id);
                  setCloudAuthState(resolvedEmail, 'local');
                }
                onStatusMessage({
                  type: 'success',
                  text: res.needsEmailConfirm
                    ? 'Đã tạo tài khoản! Vui lòng mở email xác nhận rồi đăng nhập.'
                    : 'Đã tạo tài khoản và đăng nhập thành công!',
                });
              } catch (err) {
                onStatusMessage({
                  type: 'error',
                  text:
                    err instanceof Error ? err.message : 'Đăng ký thất bại.',
                });
              } finally {
                setBusy(false);
              }
            }}
            className="rounded-xl border-2 border-[#18181B] bg-white px-4 py-2 font-black text-[#18181B] disabled:opacity-50"
          >
            Đăng ký mới
          </button>

          <button
            type="button"
            disabled={busy || !cloudEmail.trim()}
            onClick={async () => {
              setBusy(true);
              onStatusMessage(null);
              try {
                await sendMagicLink(cloudEmail);
                onStatusMessage({
                  type: 'success',
                  text: 'Đã gửi Magic Link tới email của bạn! Bấm link trên thiết bị này để đăng nhập.',
                });
              } catch (err) {
                onStatusMessage({
                  type: 'error',
                  text:
                    err instanceof Error
                      ? err.message
                      : 'Không gửi được Magic Link.',
                });
              } finally {
                setBusy(false);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#EFF6FF] px-3 py-2 font-black text-[#1D4ED8] disabled:opacity-50"
          >
            <Mail className="h-3.5 w-3.5" />
            Gửi Magic Link
          </button>
        </div>
      </div>
    </div>
  );
}

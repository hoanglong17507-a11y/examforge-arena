'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, KeyRound, X } from 'lucide-react';
import {
  ApiProviderTab,
  type SettingsStatusMessage,
} from '@/components/layout/settings/ApiProviderTab';
import { CloudSyncTab } from '@/components/layout/settings/CloudSyncTab';
import { BackupRestoreTab } from '@/components/layout/settings/BackupRestoreTab';
import { DiagnosticsTab } from '@/components/layout/settings/DiagnosticsTab';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import type { SettingsTabId } from '@/components/providers/ArenaProvider';
import type { AiProviderStore } from '@/types/arena';

interface ApiKeySettingsModalProps {
  isOpen: boolean;
  defaultTab: SettingsTabId;
  providerStore: AiProviderStore;
  onSaveProviderStore: (next: AiProviderStore) => void;
  onClose: () => void;
}

export function ApiKeySettingsModal({
  isOpen,
  defaultTab,
  providerStore,
  onSaveProviderStore,
  onClose,
}: ApiKeySettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTabId>(defaultTab);
  const [localStore, setLocalStore] = useState<AiProviderStore>(providerStore);
  const [editingId, setEditingId] = useState<string>(
    providerStore.activeProfileId
  );
  const [statusMessage, setStatusMessage] =
    useState<SettingsStatusMessage | null>(null);
  const [busy, setBusy] = useState(false);
  const providerStoreRef = useRef(providerStore);

  useEffect(() => {
    providerStoreRef.current = providerStore;
  }, [providerStore]);

  useEffect(() => {
    if (isOpen) {
      const latestStore = providerStoreRef.current;
      setActiveTab(defaultTab);
      setLocalStore(latestStore);
      setEditingId(latestStore.activeProfileId);
      setStatusMessage(null);
    }
  }, [isOpen, defaultTab]);

  useEscapeKey(isOpen && !busy, onClose);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/60 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Cấu hình Cổng AI đa nhà cung cấp, Cloud Sync và Sao lưu dữ liệu"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border-2 border-[#18181B] bg-white shadow-tactile-lg">
        <div className="flex items-center justify-between border-b-2 border-[#18181B] bg-[#FFFDF7] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#FFBE0B] text-[#18181B] shadow-tactile-sm">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-[#18181B]">
                Cài Đặt Cổng AI, Cloud Sync &amp; Sao Lưu
              </h2>
              <p className="text-xs font-medium text-[#52525B]">
                API Key chỉ lưu cục bộ (localStorage) · Hỗ trợ Gemini &amp;
                OpenAI-Compatible
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cài đặt"
            className="rounded-xl border-2 border-[#18181B] bg-white p-1.5 text-[#18181B] hover:bg-[#F4F4F5]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex overflow-x-auto border-b-2 border-[#18181B] bg-white px-5 pt-2.5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('api');
              setStatusMessage(null);
            }}
            className={`mr-4 shrink-0 border-b-[3px] pb-2.5 text-xs font-black transition-colors sm:text-sm ${
              activeTab === 'api'
                ? 'border-[#2563EB] text-[#2563EB]'
                : 'border-transparent text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            Cổng AI &amp; Key Pool ({localStore.profiles.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('cloud');
              setStatusMessage(null);
            }}
            className={`mr-4 shrink-0 border-b-[3px] pb-2.5 text-xs font-black transition-colors sm:text-sm ${
              activeTab === 'cloud'
                ? 'border-[#2563EB] text-[#2563EB]'
                : 'border-transparent text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            Đồng bộ Cloud
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('backup');
              setStatusMessage(null);
            }}
            className={`mr-4 shrink-0 border-b-[3px] pb-2.5 text-xs font-black transition-colors sm:text-sm ${
              activeTab === 'backup'
                ? 'border-[#10B981] text-[#059669]'
                : 'border-transparent text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            Sao lưu (.json)
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('diagnostics');
              setStatusMessage(null);
            }}
            className={`shrink-0 border-b-[3px] pb-2.5 text-xs font-black transition-colors sm:text-sm ${
              activeTab === 'diagnostics'
                ? 'border-[#F59E0B] text-[#B45309]'
                : 'border-transparent text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            Kiểm định kỹ thuật
          </button>
        </div>

        <div className="p-5">
          {activeTab === 'api' ? (
            <ApiProviderTab
              isOpen={isOpen}
              localStore={localStore}
              setLocalStore={setLocalStore}
              editingId={editingId}
              setEditingId={setEditingId}
              onSaveProviderStore={onSaveProviderStore}
              onStatusMessage={setStatusMessage}
            />
          ) : activeTab === 'cloud' ? (
            <CloudSyncTab
              isOpen={isOpen}
              busy={busy}
              setBusy={setBusy}
              onStatusMessage={setStatusMessage}
            />
          ) : activeTab === 'backup' ? (
            <BackupRestoreTab
              busy={busy}
              setBusy={setBusy}
              onStatusMessage={setStatusMessage}
            />
          ) : (
            <DiagnosticsTab />
          )}

          {statusMessage ? (
            <div
              className={`mt-4 flex items-start gap-2 rounded-2xl border-2 border-[#18181B] px-3.5 py-2.5 text-xs font-bold ${
                statusMessage.type === 'success'
                  ? 'bg-[#D1FAE5] text-[#065F46]'
                  : 'bg-[#FFE4E6] text-[#9F1239]'
              }`}
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{statusMessage.text}</span>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

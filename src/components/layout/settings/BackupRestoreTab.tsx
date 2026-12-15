'use client';

import React, { useRef, useState } from 'react';
import { Database, Download, RefreshCw, Upload } from 'lucide-react';
import {
  downloadArenaBackupFile,
  importArenaDatabaseJson,
} from '@/lib/db/backup';
import { soundEngine } from '@/lib/audio/soundEngine';
import type { SettingsStatusMessage } from '@/components/layout/settings/ApiProviderTab';

interface BackupRestoreTabProps {
  busy: boolean;
  setBusy: React.Dispatch<React.SetStateAction<boolean>>;
  onStatusMessage: (msg: SettingsStatusMessage | null) => void;
}

export function BackupRestoreTab({
  busy,
  setBusy,
  onStatusMessage,
}: BackupRestoreTabProps) {
  const [importStrategy, setImportStrategy] = useState<'replace' | 'merge'>(
    'replace'
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExport = async () => {
    setBusy(true);
    onStatusMessage(null);
    try {
      const payload = await downloadArenaBackupFile();
      soundEngine.playPowerUp();
      onStatusMessage({
        type: 'success',
        text: `Đã xuất bản sao lưu JSON: ${payload.documents.length} tài liệu, ${payload.topics.length} chương, ${payload.questions.length} câu hỏi.`,
      });
    } catch (err) {
      onStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Lỗi khi xuất tệp JSON.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    onStatusMessage(null);
    try {
      const text = await file.text();
      const summary = await importArenaDatabaseJson(text, importStrategy);
      soundEngine.playCorrect(2);
      onStatusMessage({
        type: 'success',
        text: `Khôi phục thành công (${importStrategy === 'replace' ? 'Ghi đè' : 'Gộp'}): ${summary.documentsCount} tài liệu, ${summary.topicsCount} chương, ${summary.questionsCount} câu hỏi.`,
      });
    } catch (err) {
      soundEngine.playWrong();
      onStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Lỗi khi nhập tệp JSON.',
      });
    } finally {
      setBusy(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleResetDemo = async () => {
    setBusy(true);
    onStatusMessage(null);
    try {
      const { resetDemoData } = await import('@/lib/db/demoSeed');
      await resetDemoData();
      soundEngine.playPowerUp();
      onStatusMessage({
        type: 'success',
        text: 'Đã khôi phục nguyên bản Bộ đề Demo Vật Lý & Giải Tích (24 câu hỏi chuẩn KaTeX).',
      });
    } catch (err) {
      onStatusMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể khôi phục bộ đề Demo.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4 shadow-tactile-sm">
        <div className="mb-2 flex items-center gap-2 text-sm font-black text-[#18181B]">
          <Database className="h-4 w-4 text-[#059669]" />
          Xuất toàn bộ cơ sở dữ liệu IndexedDB
        </div>
        <p className="mb-3 text-xs font-medium text-[#52525B]">
          Bao gồm toàn bộ tài liệu, chương mục, câu hỏi đã sửa, lịch sử trả lời,
          kho lỗi sai, phiên học và điểm XP.
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={handleExport}
          className="inline-flex items-center gap-2 rounded-xl border-2 border-[#18181B] bg-[#10B981] px-4 py-2 text-xs font-black text-[#18181B] shadow-tactile transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-60"
        >
          <Download className="h-4 w-4" />
          Tải xuống Backup (.json)
        </button>
      </div>

      <div className="rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4 shadow-tactile-sm">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-sm font-black text-[#18181B]">
            <Upload className="h-4 w-4 text-[#2563EB]" />
            Khôi phục từ tệp sao lưu (.json)
          </span>
          <div className="flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setImportStrategy('replace')}
              className={`rounded-lg px-2.5 py-1 font-bold ${
                importStrategy === 'replace'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#52525B]'
              }`}
            >
              Ghi đè toàn bộ
            </button>
            <button
              type="button"
              onClick={() => setImportStrategy('merge')}
              className={`rounded-lg px-2.5 py-1 font-bold ${
                importStrategy === 'merge'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#52525B]'
              }`}
            >
              Gộp dữ liệu
            </button>
          </div>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          disabled={busy}
          onChange={handleImportFile}
          className="block w-full cursor-pointer text-xs text-[#18181B] file:mr-3 file:rounded-lg file:border-2 file:border-[#18181B] file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-black file:text-[#18181B] hover:file:bg-[#EFF6FF]"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#18181B] bg-[#FEF9C3] px-4 py-3">
        <span className="text-xs font-bold text-[#854D0E]">
          Khôi phục lại 24 câu hỏi Demo gốc (giữ nguyên dữ liệu khác)
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={handleResetDemo}
          className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-white px-3 py-1.5 text-xs font-black text-[#18181B] hover:bg-[#FFFDF7] disabled:opacity-60"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Nạp lại Demo
        </button>
      </div>
    </div>
  );
}

'use client';

import React from 'react';
import { Loader2, StopCircle } from 'lucide-react';
import type { IngestionProgress } from '@/lib/ai/ingestionPipeline';

interface ChunkProgressPanelProps {
  progress: IngestionProgress;
  onAbort: () => void;
}

export function ChunkProgressPanel({
  progress,
  onAbort,
}: ChunkProgressPanelProps) {
  const chunkRatio =
    progress.totalChunks > 0
      ? Math.min(100, Math.round((progress.currentChunk / progress.totalChunks) * 100))
      : 0;

  return (
    <div className="rounded-2xl border border-arena-electric/45 bg-arena-surface p-4 shadow-arena-glow">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Loader2 className="h-5 w-5 animate-spin text-arena-electric" />
          <div>
            <p className="text-sm font-bold text-white">
              Tệp {progress.fileIndex + 1}/{progress.totalFiles}:{' '}
              {progress.fileName}
            </p>
            <p className="text-xs text-sky-300">
              {progress.pageRangeLabel} · {progress.statusText}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onAbort}
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
        >
          <StopCircle className="h-4 w-4" />
          Hủy quá trình
        </button>
      </div>

      <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-arena-canvas">
        <div
          className="h-full rounded-full bg-gradient-to-r from-arena-electric via-sky-400 to-arena-emerald transition-all duration-300"
          style={{ width: `${Math.max(6, chunkRatio)}%` }}
        />
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>
          Tiến độ cụm: <strong className="text-white">{progress.currentChunk}</strong> /{' '}
          {progress.totalChunks} ({chunkRatio}%)
        </span>
        <span>
          Đã lưu cuốn chiếu:{' '}
          <strong className="text-emerald-300">{progress.topicsFound} chương</strong> ·{' '}
          <strong className="text-amber-300">{progress.questionsSaved} câu hỏi</strong>
        </span>
      </div>
    </div>
  );
}

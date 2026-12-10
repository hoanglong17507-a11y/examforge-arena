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
    <div className="rounded-3xl border-2 border-[#18181B] bg-[#EFF6FF] p-4 shadow-tactile">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
          <div>
            <p className="text-sm font-black text-[#18181B]">
              Tệp {progress.fileIndex + 1}/{progress.totalFiles}:{' '}
              {progress.fileName}
            </p>
            <p className="text-xs font-bold text-[#1D4ED8]">
              {progress.pageRangeLabel} · {progress.statusText}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onAbort}
          className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#FFE4E6] px-3 py-1.5 text-xs font-black text-[#BE123C] hover:bg-[#FECDD3]"
        >
          <StopCircle className="h-4 w-4" />
          Hủy quá trình
        </button>
      </div>

      <div className="mt-3 h-3 w-full overflow-hidden rounded-full border-2 border-[#18181B] bg-white">
        <div
          className="h-full bg-[#10B981] transition-all duration-300"
          style={{ width: `${Math.max(6, chunkRatio)}%` }}
        />
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#52525B]">
        <span>
          Tiến độ cụm: <strong className="text-[#18181B]">{progress.currentChunk}</strong> /{' '}
          {progress.totalChunks} ({chunkRatio}%)
        </span>
        <span>
          Đã lưu cuốn chiếu:{' '}
          <strong className="text-[#059669]">{progress.topicsFound} chương</strong> ·{' '}
          <strong className="text-[#D97706]">{progress.questionsSaved} câu hỏi</strong>
        </span>
      </div>
    </div>
  );
}

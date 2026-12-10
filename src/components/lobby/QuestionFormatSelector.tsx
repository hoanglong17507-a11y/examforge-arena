'use client';

import React from 'react';
import { CheckSquare, Shuffle, Square } from 'lucide-react';
import { soundEngine } from '@/lib/audio/soundEngine';
import type { QuestionType } from '@/types/arena';

const FORMAT_OPTIONS: Array<{
  id: QuestionType;
  label: string;
  desc: string;
}> = [
  {
    id: 'single_choice',
    label: '1 Đáp án',
    desc: 'Chọn A/B/C/D nhanh',
  },
  {
    id: 'multi_choice',
    label: 'Nhiều đáp án',
    desc: 'Chọn nhiều phương án đúng',
  },
  {
    id: 'short_answer',
    label: 'Điền kết quả',
    desc: 'Nhập số / công thức SI',
  },
  {
    id: 'spot_the_error',
    label: 'Tìm bước sai',
    desc: 'Bắt lỗi logic 4 bước',
  },
];

interface QuestionFormatSelectorProps {
  selectedTypes: QuestionType[];
  onChangeTypes: (next: QuestionType[]) => void;
  formatCounts: Record<QuestionType, number>;
  totalMatchedCount: number;
  hasSelectedTopics: boolean;
  accent?: 'blue' | 'coral';
  heading?: string;
}

export function QuestionFormatSelector({
  selectedTypes,
  onChangeTypes,
  formatCounts,
  totalMatchedCount,
  hasSelectedTopics,
  accent = 'blue',
  heading = 'Định Dạng Câu Hỏi (Chọn nhiều để xen kẽ)',
}: QuestionFormatSelectorProps) {
  const toggleType = (type: QuestionType) => {
    soundEngine.playClick();
    if (selectedTypes.includes(type)) {
      if (selectedTypes.length === 1) return; // Always keep at least 1 format active
      onChangeTypes(selectedTypes.filter((t) => t !== type));
    } else {
      onChangeTypes([...selectedTypes, type]);
    }
  };

  const applyMixPreset = (types: QuestionType[]) => {
    soundEngine.playClick();
    onChangeTypes(types);
  };

  const activeCardClass =
    accent === 'coral'
      ? 'border-[#18181B] bg-[#F43F5E] text-white shadow-tactile-sm'
      : 'border-[#18181B] bg-[#2563EB] text-white shadow-tactile-sm';

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-black text-[#18181B]">{heading}</h2>
        {selectedTypes.length >= 2 ? (
          <span
            data-testid="interleave-status-badge"
            className="inline-flex items-center gap-1 rounded-full border-2 border-[#18181B] bg-[#D1FAE5] px-2.5 py-0.5 text-[10px] font-black text-[#065F46]"
          >
            <Shuffle className="h-3 w-3" />
            Xen kẽ {selectedTypes.length} dạng · {totalMatchedCount} câu
          </span>
        ) : null}
      </div>

      {/* Multi-format Combo Presets */}
      <div className="flex flex-wrap gap-1.5 text-[11px]">
        <button
          type="button"
          onClick={() =>
            applyMixPreset([
              'single_choice',
              'multi_choice',
              'short_answer',
              'spot_the_error',
            ])
          }
          data-testid="preset-mix-all-formats"
          className="rounded-lg border-2 border-[#18181B] bg-[#FEF3C7] px-2.5 py-1 font-extrabold text-[#92400E] hover:brightness-95"
        >
          Trộn tất cả 4 dạng
        </button>
        <button
          type="button"
          onClick={() => applyMixPreset(['single_choice', 'short_answer'])}
          className="rounded-lg border-2 border-[#18181B] bg-white px-2.5 py-1 font-extrabold text-[#18181B] hover:bg-[#EFF6FF]"
        >
          Trắc nghiệm + Điền số
        </button>
        <button
          type="button"
          onClick={() => applyMixPreset(['single_choice', 'spot_the_error'])}
          className="rounded-lg border-2 border-[#18181B] bg-white px-2.5 py-1 font-extrabold text-[#18181B] hover:bg-[#FFF1F3]"
        >
          Trắc nghiệm + Tìm bước sai
        </button>
      </div>

      {/* 4 Interactive Toggle Cards */}
      <div className="grid grid-cols-2 gap-2">
        {FORMAT_OPTIONS.map((item) => {
          const active = selectedTypes.includes(item.id);
          const count = formatCounts[item.id] ?? 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => toggleType(item.id)}
              data-testid={`format-toggle-${item.id}`}
              aria-pressed={active}
              className={`flex flex-col justify-between rounded-2xl border-2 p-2.5 text-left transition ${
                active
                  ? activeCardClass
                  : 'border-[#D4D4D8] bg-[#FFFDF7] text-[#3F3F46] hover:border-[#18181B]'
              }`}
            >
              <div className="flex items-start justify-between gap-1.5">
                <span className="text-xs font-black">{item.label}</span>
                {active ? (
                  <CheckSquare className="h-4 w-4 shrink-0 text-white" />
                ) : (
                  <Square className="h-4 w-4 shrink-0 text-[#71717A]" />
                )}
              </div>
              <div className="mt-1 flex items-center justify-between gap-1 text-[10px]">
                <span className={active ? 'text-white/90' : 'text-[#52525B]'}>
                  {item.desc}
                </span>
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 font-mono font-black ${
                    active
                      ? 'bg-black/20 text-white'
                      : 'border border-[#D4D4D8] bg-white text-[#18181B]'
                  }`}
                >
                  {hasSelectedTopics ? `${count}` : '0'}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

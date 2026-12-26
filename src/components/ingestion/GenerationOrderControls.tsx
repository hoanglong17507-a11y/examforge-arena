'use client';

import React from 'react';
import { Sparkles, Wand2 } from 'lucide-react';
import {
  CUSTOM_ORDER_CHIPS,
  DIFFICULTY_ORDER_PRESETS,
  type GenerationDifficultyPreset,
} from '@/lib/ai/generationOrder';
import { soundEngine } from '@/lib/audio/soundEngine';

interface GenerationOrderControlsProps {
  difficultyPreset: GenerationDifficultyPreset;
  customOrder: string;
  disabled?: boolean;
  compact?: boolean;
  onChangePreset: (preset: GenerationDifficultyPreset) => void;
  onChangeCustomOrder: (order: string) => void;
}

export function GenerationOrderControls({
  difficultyPreset,
  customOrder,
  disabled = false,
  compact = false,
  onChangePreset,
  onChangeCustomOrder,
}: GenerationOrderControlsProps) {
  const conceptCorePreset = DIFFICULTY_ORDER_PRESETS.find(
    (p) => p.value === 'concept_core'
  );
  const mainPresets = DIFFICULTY_ORDER_PRESETS.filter(
    (p) => p.value !== 'balanced' && p.value !== 'concept_core'
  );
  const balancedPreset = DIFFICULTY_ORDER_PRESETS.find(
    (p) => p.value === 'balanced'
  );

  const handleAppendChip = (chip: string) => {
    soundEngine.playClick();
    const current = customOrder.trim();
    if (!current) {
      onChangeCustomOrder(chip);
      return;
    }
    if (current.toLowerCase().includes(chip.toLowerCase())) {
      return;
    }
    onChangeCustomOrder(`${current}; ${chip}`);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-black text-[#18181B]">
          <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
          <span>Yêu cầu sinh đề (3 mức tự động + Order riêng)</span>
        </div>
        {balancedPreset ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              soundEngine.playClick();
              onChangePreset('balanced');
            }}
            className={`rounded-lg border-2 border-[#18181B] px-2 py-0.5 text-[11px] font-black transition disabled:opacity-50 ${
              difficultyPreset === 'balanced'
                ? `${balancedPreset.activeClass} shadow-tactile-sm`
                : 'bg-white text-[#52525B] hover:bg-[#FFFDF7]'
            }`}
          >
            {balancedPreset.shortLabel}
          </button>
        ) : null}
      </div>

      {/* Preset khuyên dùng cho thi tự luận: Bản chất -> Vận dụng */}
      {conceptCorePreset ? (
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            soundEngine.playClick();
            onChangePreset('concept_core');
          }}
          className={`min-h-[46px] w-full rounded-2xl border-2 border-[#18181B] px-3 py-2.5 text-left transition disabled:opacity-50 ${
            difficultyPreset === 'concept_core'
              ? `${conceptCorePreset.activeClass} shadow-tactile-sm`
              : 'bg-[#FFFDF7] text-[#18181B] hover:bg-[#EDE9FE]/50'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-black">
              ★ {conceptCorePreset.shortLabel} — {conceptCorePreset.title}
            </span>
            {difficultyPreset === 'concept_core' ? (
              <span className="rounded-md border border-[#18181B] bg-white px-1.5 py-0.5 text-[10px] font-black text-[#18181B]">
                Đang chọn
              </span>
            ) : null}
          </div>
          {!compact ? (
            <p className="mt-0.5 text-[11px] font-medium leading-snug opacity-85">
              {conceptCorePreset.description}
            </p>
          ) : null}
        </button>
      ) : null}

      {/* 3 nút chọn nhanh mặc định */}
      <div
        className={`grid gap-2 ${compact ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1'}`}
      >
        {mainPresets.map((preset) => {
          const isActive = difficultyPreset === preset.value;
          return (
            <button
              key={String(preset.value)}
              type="button"
              disabled={disabled}
              onClick={() => {
                soundEngine.playClick();
                onChangePreset(preset.value);
              }}
              className={`min-h-[44px] w-full rounded-2xl border-2 border-[#18181B] px-3 py-2 text-left transition disabled:opacity-50 ${
                isActive
                  ? `${preset.activeClass} shadow-tactile-sm`
                  : 'bg-[#FFFDF7] text-[#18181B] hover:bg-[#EFF6FF]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black">
                  {preset.shortLabel} — {preset.title}
                </span>
                {isActive ? (
                  <span className="rounded-md border border-[#18181B] bg-white px-1.5 py-0.5 text-[10px] font-black text-[#18181B]">
                    Đang chọn
                  </span>
                ) : null}
              </div>
              {!compact ? (
                <p className="mt-0.5 text-[11px] font-medium leading-snug opacity-85">
                  {preset.description}
                </p>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Ô nhập yêu cầu riêng */}
      <div className="rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-3">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label className="flex items-center gap-1.5 text-[11px] font-black text-[#18181B]">
            <Wand2 className="h-3.5 w-3.5 text-[#2563EB]" />
            Yêu cầu riêng cho AI (Custom Order — tùy chọn)
          </label>
          {customOrder.trim() ? (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChangeCustomOrder('')}
              className="text-[11px] font-bold text-[#E11D48] hover:underline disabled:opacity-50"
            >
              Xóa order
            </button>
          ) : null}
        </div>
        <textarea
          rows={compact ? 2 : 3}
          value={customOrder}
          disabled={disabled}
          onChange={(e) => onChangeCustomOrder(e.target.value)}
          placeholder="Để trống nếu dùng mặc định theo Mức 1/2/3. Hoặc ghi: Ưu tiên câu dạng tìm bước giải sai, tập trung phần biến đổi Laplace, giữ đúng ký hiệu slide chương 3..."
          className="w-full rounded-xl border-2 border-[#D4D4D8] bg-white px-3 py-2 text-xs font-medium text-[#18181B] placeholder:text-[#71717A] focus:border-[#2563EB] focus:outline-none disabled:opacity-60"
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {CUSTOM_ORDER_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={disabled}
              onClick={() => handleAppendChip(chip)}
              className="rounded-lg border border-[#18181B] bg-white px-2 py-1 text-[10px] font-bold text-[#3F3F46] transition hover:bg-[#EFF6FF] disabled:opacity-50"
            >
              + {chip}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

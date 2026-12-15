'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Cpu,
  FlaskConical,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import type {
  DiscoveredModel,
  ModelTestResult,
} from '@/lib/ai/modelDiscovery';

interface ModelSelectorComboboxProps {
  value: string;
  onChange: (modelId: string) => void;
  models: DiscoveredModel[];
  isLoading: boolean;
  hasApiKey: boolean;
  discoveryNote?: string | null;
  onRefresh: () => void;
  onTestModel: () => void;
  isTesting: boolean;
  testResult: ModelTestResult | null;
}

export function ModelSelectorCombobox({
  value,
  onChange,
  models,
  isLoading,
  hasApiKey,
  discoveryNote,
  onRefresh,
  onTestModel,
  isTesting,
  testResult,
}: ModelSelectorComboboxProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [manualMode, setManualMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setSearchQuery('');
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  const activeModel = useMemo(
    () => models.find((m) => m.id === value) ?? null,
    [models, value]
  );

  const filteredModels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return models;
    return models.filter(
      (m) =>
        m.id.toLowerCase().includes(q) ||
        m.displayName.toLowerCase().includes(q) ||
        (m.tierBadge?.toLowerCase().includes(q) ?? false)
    );
  }, [models, searchQuery]);

  return (
    <div ref={containerRef} className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor="default-model-select"
          className="inline-flex items-center gap-1.5 text-xs font-black text-[#18181B]"
        >
          <Cpu className="h-3.5 w-3.5 text-[#2563EB]" />
          <span>Model AI sử dụng</span>
          {isLoading ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-[#18181B] bg-[#EFF6FF] px-1.5 py-0.5 text-[10px] font-black text-[#1D4ED8]">
              <Loader2 className="h-3 w-3 animate-spin" />
              Đang quét...
            </span>
          ) : null}
        </label>

        {!hasApiKey ? (
          <span className="text-[11px] font-bold text-[#B45309]">
            Nhập API Key để tự động tải danh sách model khả dụng
          </span>
        ) : models.length > 0 ? (
          <span className="font-mono text-[11px] font-bold text-[#059669]">
            {models.length} model khả dụng
          </span>
        ) : null}
      </div>

      {/* Combobox Row + Refresh + Quick Test */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
        <div className="relative flex-1">
          {manualMode ? (
            <div className="flex items-center gap-1.5">
              <input
                id="default-model-select"
                type="text"
                value={value}
                onChange={(e) =>
                  onChange(e.target.value.replace(/^models\//, ''))
                }
                placeholder="Nhập mã model (VD: gemini-3.5-flash-lite)"
                data-testid="manual-model-input"
                className="min-h-[42px] w-full rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 font-mono text-xs text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
              <button
                type="button"
                onClick={() => {
                  setManualMode(false);
                  setIsOpen(true);
                }}
                className="min-h-[42px] shrink-0 rounded-xl border-2 border-[#18181B] bg-[#EFF6FF] px-2.5 text-[11px] font-black text-[#1D4ED8] hover:bg-[#DBEAFE]"
              >
                Chọn từ list
              </button>
            </div>
          ) : (
            <button
              id="default-model-select"
              type="button"
              onClick={() => setIsOpen((prev) => !prev)}
              aria-expanded={isOpen}
              data-testid="model-combobox-trigger"
              className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-left transition hover:bg-[#FFFDF7] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-xs font-extrabold text-[#18181B]">
                    {activeModel?.displayName ?? (value || 'Chọn model...')}
                  </span>
                  {activeModel?.tierBadge ? (
                    <span
                      className={`rounded border border-[#18181B] px-1.5 py-0.5 text-[10px] font-black ${
                        activeModel.isRecommended
                          ? 'bg-[#D1FAE5] text-[#065F46]'
                          : activeModel.isExperimental
                            ? 'bg-[#FEF3C7] text-[#92400E]'
                            : 'bg-[#EFF6FF] text-[#1D4ED8]'
                      }`}
                    >
                      {activeModel.tierBadge}
                    </span>
                  ) : null}
                </div>
                <div className="truncate font-mono text-[11px] text-[#52525B]">
                  {value || 'Chưa chọn model'}
                  {activeModel?.contextBadge
                    ? ` · ${activeModel.contextBadge}`
                    : ''}
                </div>
              </div>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[#52525B] transition-transform ${
                  isOpen ? 'rotate-180 text-[#18181B]' : ''
                }`}
              />
            </button>
          )}

          {/* Dropdown List */}
          {isOpen && !manualMode ? (
            <div
              data-testid="model-combobox-dropdown"
              className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-2xl border-2 border-[#18181B] bg-white shadow-tactile-lg"
            >
              <div className="border-b-2 border-[#18181B] bg-[#FFFDF7] p-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#52525B]" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm nhanh model (VD: flash-lite, pro, 3.5)..."
                    data-testid="model-search-input"
                    className="w-full rounded-lg border-2 border-[#18181B] bg-white py-1.5 pl-8 pr-3 text-xs text-[#18181B] placeholder-[#71717A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>
              </div>

              <div className="max-h-60 overflow-y-auto p-1.5">
                {filteredModels.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-[#52525B]">
                    Không có model nào khớp &quot;{searchQuery}&quot;.
                  </div>
                ) : (
                  filteredModels.map((m) => {
                    const selected = m.id === value;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          onChange(m.id);
                          setIsOpen(false);
                        }}
                        data-testid={`model-option-${m.id}`}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition ${
                          selected
                            ? 'border-2 border-[#18181B] bg-[#EFF6FF] text-[#18181B]'
                            : 'text-[#18181B] hover:bg-[#F4F4F5]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-extrabold text-[#18181B]">
                              {m.displayName}
                            </span>
                            {m.tierBadge ? (
                              <span
                                className={`inline-flex items-center gap-0.5 rounded border border-[#18181B] px-1.5 py-0.5 text-[10px] font-black ${
                                  m.isRecommended
                                    ? 'bg-[#D1FAE5] text-[#065F46]'
                                    : m.isExperimental
                                      ? 'bg-[#FEF3C7] text-[#92400E]'
                                      : 'bg-[#EFF6FF] text-[#1D4ED8]'
                                }`}
                              >
                                {m.isRecommended ? (
                                  <Sparkles className="h-2.5 w-2.5" />
                                ) : null}
                                {m.tierBadge}
                              </span>
                            ) : null}
                            {m.contextBadge ? (
                              <span className="rounded border border-[#D4D4D8] bg-[#FFFDF7] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#52525B]">
                                {m.contextBadge}
                              </span>
                            ) : null}
                          </div>
                          <div className="truncate font-mono text-[11px] text-[#52525B]">
                            {m.id}
                          </div>
                        </div>

                        {selected ? (
                          <Check className="h-4 w-4 shrink-0 text-[#059669]" />
                        ) : null}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="border-t-2 border-[#18181B] bg-[#FFFDF7] p-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setManualMode(true);
                    setIsOpen(false);
                  }}
                  data-testid="manual-model-toggle-btn"
                  className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-black text-[#2563EB] hover:bg-[#EFF6FF]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Tự nhập mã model thủ công...
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Refresh & Test Buttons */}
        <div className="flex items-stretch gap-1.5">
          <button
            type="button"
            disabled={isLoading || !hasApiKey}
            onClick={onRefresh}
            title="Quét lại danh sách model từ API"
            data-testid="refresh-models-btn"
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-white px-3 text-xs font-black text-[#18181B] shadow-tactile-sm transition hover:bg-[#F4F4F5] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-45"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
            />
            <span className="sm:hidden">Quét lại</span>
          </button>

          <button
            type="button"
            disabled={isTesting || !value.trim()}
            onClick={onTestModel}
            data-testid="test-model-btn"
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-[#18181B] bg-[#EFF6FF] px-3 text-xs font-black text-[#1D4ED8] shadow-tactile-sm transition hover:bg-[#DBEAFE] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-45 sm:flex-initial"
          >
            {isTesting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FlaskConical className="h-3.5 w-3.5" />
            )}
            <span>Kiểm tra model</span>
          </button>
        </div>
      </div>

      {/* Discovery warning / note */}
      {discoveryNote ? (
        <p className="text-[11px] font-semibold text-[#B45309]">{discoveryNote}</p>
      ) : null}

      {/* Quick Test Result Feedback */}
      {testResult ? (
        <div
          data-testid="model-test-result"
          className={`flex items-start gap-2 rounded-xl border-2 border-[#18181B] px-3 py-2 text-xs ${
            testResult.ok
              ? 'bg-[#D1FAE5] text-[#065F46]'
              : 'bg-[#FFE4E6] text-[#9F1239]'
          }`}
        >
          {testResult.ok ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#E11D48]" />
          )}
          <div>
            <div className="font-bold">{testResult.message}</div>
            {testResult.suggestion ? (
              <div className="mt-0.5 text-[11px] font-medium text-[#18181B]">
                {testResult.suggestion}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

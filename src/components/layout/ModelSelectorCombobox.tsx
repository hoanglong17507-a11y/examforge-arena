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
    if (isOpen) {
      setSearchQuery('');
      window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 20);
    }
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
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300"
        >
          <Cpu className="h-3.5 w-3.5 text-arena-electric" />
          <span>Model AI sử dụng</span>
          {isLoading ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-arena-electric/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
              <Loader2 className="h-3 w-3 animate-spin" />
              Đang quét...
            </span>
          ) : null}
        </label>

        {!hasApiKey ? (
          <span className="text-[11px] font-medium text-amber-300">
            Nhập API Key để tự động tải danh sách model khả dụng
          </span>
        ) : models.length > 0 ? (
          <span className="font-mono text-[11px] text-emerald-300">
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
                className="min-h-[42px] w-full rounded-xl border border-arena-electric bg-arena-canvas px-3 py-2 font-mono text-xs text-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  setManualMode(false);
                  setIsOpen(true);
                }}
                className="min-h-[42px] shrink-0 rounded-xl border border-arena-border bg-arena-elevated px-2.5 text-[11px] font-bold text-sky-200 hover:border-arena-electric"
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
              className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl border border-arena-border bg-arena-canvas px-3 py-2 text-left transition hover:border-arena-electric focus:border-arena-electric focus:outline-none"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-xs font-bold text-white">
                    {activeModel?.displayName ?? (value || 'Chọn model...')}
                  </span>
                  {activeModel?.tierBadge ? (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        activeModel.isRecommended
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : activeModel.isExperimental
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-sky-500/20 text-sky-200'
                      }`}
                    >
                      {activeModel.tierBadge}
                    </span>
                  ) : null}
                </div>
                <div className="truncate font-mono text-[11px] text-slate-400">
                  {value || 'Chưa chọn model'}
                  {activeModel?.contextBadge
                    ? ` · ${activeModel.contextBadge}`
                    : ''}
                </div>
              </div>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                  isOpen ? 'rotate-180 text-white' : ''
                }`}
              />
            </button>
          )}

          {/* Dropdown List */}
          {isOpen && !manualMode ? (
            <div
              data-testid="model-combobox-dropdown"
              className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-2xl border border-arena-border bg-[#0F172A] shadow-2xl"
            >
              <div className="border-b border-arena-border bg-arena-canvas/80 p-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm nhanh model (VD: flash-lite, pro, 3.5)..."
                    data-testid="model-search-input"
                    className="w-full rounded-lg border border-arena-border bg-arena-surface py-1.5 pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:border-arena-electric focus:outline-none"
                  />
                </div>
              </div>

              <div className="max-h-60 overflow-y-auto p-1.5">
                {filteredModels.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-slate-400">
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
                            ? 'bg-arena-electric/25 text-white'
                            : 'text-slate-200 hover:bg-arena-elevated'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-white">
                              {m.displayName}
                            </span>
                            {m.tierBadge ? (
                              <span
                                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  m.isRecommended
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : m.isExperimental
                                      ? 'bg-amber-500/20 text-amber-300'
                                      : 'bg-sky-500/20 text-sky-200'
                                }`}
                              >
                                {m.isRecommended ? (
                                  <Sparkles className="h-2.5 w-2.5" />
                                ) : null}
                                {m.tierBadge}
                              </span>
                            ) : null}
                            {m.contextBadge ? (
                              <span className="rounded bg-arena-canvas px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                                {m.contextBadge}
                              </span>
                            ) : null}
                          </div>
                          <div className="truncate font-mono text-[11px] text-slate-400">
                            {m.id}
                          </div>
                        </div>

                        {selected ? (
                          <Check className="h-4 w-4 shrink-0 text-arena-emerald" />
                        ) : null}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="border-t border-arena-border bg-arena-canvas/90 p-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setManualMode(true);
                    setIsOpen(false);
                  }}
                  data-testid="manual-model-toggle-btn"
                  className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-sky-300 hover:bg-arena-elevated"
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
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-arena-border bg-arena-canvas px-3 text-xs font-bold text-slate-200 transition hover:border-arena-electric hover:text-white disabled:opacity-45"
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
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-sky-400/45 bg-sky-500/15 px-3 text-xs font-bold text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-45 sm:flex-initial"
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
        <p className="text-[11px] text-amber-300">{discoveryNote}</p>
      ) : null}

      {/* Quick Test Result Feedback */}
      {testResult ? (
        <div
          data-testid="model-test-result"
          className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
            testResult.ok
              ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/45 bg-rose-500/10 text-rose-200'
          }`}
        >
          {testResult.ok ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
          )}
          <div>
            <div className="font-semibold">{testResult.message}</div>
            {testResult.suggestion ? (
              <div className="mt-0.5 text-[11px] text-amber-200">
                {testResult.suggestion}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

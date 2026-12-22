'use client';

import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  ChevronUp,
  FileText,
  Layers,
  MinusSquare,
  Search,
  Square,
} from 'lucide-react';
import {
  compareDocumentGroupsForPicker,
  makeUnassignedTopicId,
} from '@/lib/engine/deckBuilder';
import { soundEngine } from '@/lib/audio/soundEngine';
import type {
  DocumentRecord,
  QuestionRecord,
  TopicPriorityTag,
  TopicRecord,
} from '@/types/arena';

const PRIORITY_BADGE: Record<
  TopicPriorityTag,
  { label: string; className: string }
> = {
  core: {
    label: 'Cốt lõi',
    className: 'bg-[#EDE9FE] text-[#5B21B6] border-[#18181B]',
  },
  high_yield: {
    label: 'Hay ra thi',
    className: 'bg-[#FEF3C7] text-[#92400E] border-[#18181B]',
  },
  trap_heavy: {
    label: 'Bẫy dễ sai',
    className: 'bg-[#FFE4E6] text-[#BE123C] border-[#18181B]',
  },
};

interface DocumentChapterPickerProps {
  documents: DocumentRecord[];
  topics: TopicRecord[];
  questions: QuestionRecord[];
  selectedTopicIds: string[];
  onChangeSelected: (nextIds: string[]) => void;
  accent?: 'blue' | 'coral';
  maxHeightClass?: string;
  hideEmptyDocs?: boolean;
  initialExpandedDocId?: string;
}

export function DocumentChapterPicker({
  documents,
  topics,
  questions,
  selectedTopicIds,
  onChangeSelected,
  accent = 'blue',
  maxHeightClass = 'max-h-[420px]',
  hideEmptyDocs = false,
  initialExpandedDocId,
}: DocumentChapterPickerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = useDeferredValue(searchQuery);
  const [showEmptyDocs, setShowEmptyDocs] = useState(false);
  const [expandedDocIds, setExpandedDocIds] = useState<Record<string, boolean>>(
    () => (initialExpandedDocId ? { [initialExpandedDocId]: true } : {})
  );

  const validTopicIdSet = useMemo(
    () => new Set(topics.map((t) => t.id)),
    [topics]
  );

  const topicsByDocId = useMemo(() => {
    const map = new Map<string, TopicRecord[]>();
    for (const t of topics) {
      const list = map.get(t.documentId);
      if (list) {
        list.push(t);
      } else {
        map.set(t.documentId, [t]);
      }
    }
    return map;
  }, [topics]);

  const questionCountByBucket = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of questions) {
      const key =
        q.topicId && validTopicIdSet.has(q.topicId)
          ? q.topicId
          : makeUnassignedTopicId(q.documentId);
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [questions, validTopicIdSet]);

  const docGroups = useMemo(() => {
    return documents
      .map((doc) => {
        const docTopics = topicsByDocId.get(doc.id) ?? [];
        const unassignedKey = makeUnassignedTopicId(doc.id);
        const unassignedCount = questionCountByBucket.get(unassignedKey) ?? 0;

        const selectableIds = docTopics.map((t) => t.id);
        if (unassignedCount > 0) {
          selectableIds.push(unassignedKey);
        }

        const totalQuestions = selectableIds.reduce(
          (sum, id) => sum + (questionCountByBucket.get(id) ?? 0),
          0
        );

        return {
          doc,
          docTopics,
          unassignedKey,
          unassignedCount,
          selectableIds,
          totalQuestions,
        };
      })
      .filter((g) => g.selectableIds.length > 0 || g.totalQuestions > 0)
      .sort(compareDocumentGroupsForPicker);
  }, [documents, topicsByDocId, questionCountByBucket]);

  const emptyDocCount = useMemo(
    () => docGroups.filter((g) => g.totalQuestions === 0).length,
    [docGroups]
  );

  const visibleGroups = useMemo(() => {
    if (hideEmptyDocs && !showEmptyDocs) {
      return docGroups.filter((g) => g.totalQuestions > 0);
    }
    return docGroups;
  }, [docGroups, hideEmptyDocs, showEmptyDocs]);

  // Expand initialExpandedDocId when provided (e.g. from /lobby?doc=...)
  useEffect(() => {
    if (!initialExpandedDocId) return;
    setExpandedDocIds((prev) =>
      prev[initialExpandedDocId]
        ? prev
        : { ...prev, [initialExpandedDocId]: true }
    );
  }, [initialExpandedDocId]);

  // Expand documents that already contain pre-selected items (e.g., from /library?topics=...)
  useEffect(() => {
    if (selectedTopicIds.length === 0) return;
    setExpandedDocIds((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const group of docGroups) {
        if (
          group.selectableIds.some((id) => selectedTopicIds.includes(id)) &&
          next[group.doc.id] === undefined
        ) {
          next[group.doc.id] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [docGroups, selectedTopicIds]);

  const allSelectableIds = useMemo(
    () => visibleGroups.flatMap((g) => g.selectableIds),
    [visibleGroups]
  );

  const filteredGroups = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q) return visibleGroups;

    return visibleGroups
      .map((group) => {
        const docMatches = group.doc.title.toLowerCase().includes(q);
        if (docMatches) return group;
        const matchedTopics = group.docTopics.filter((t) =>
          t.title.toLowerCase().includes(q)
        );
        if (matchedTopics.length === 0) return null;
        return {
          ...group,
          docTopics: matchedTopics,
        };
      })
      .filter((g): g is NonNullable<typeof g> => Boolean(g));
  }, [visibleGroups, deferredSearch]);

  const selectedSet = useMemo(
    () => new Set(selectedTopicIds),
    [selectedTopicIds]
  );

  const toggleItem = (id: string) => {
    soundEngine.playClick();
    if (selectedSet.has(id)) {
      onChangeSelected(selectedTopicIds.filter((x) => x !== id));
    } else {
      onChangeSelected([...selectedTopicIds, id]);
    }
  };

  const toggleDocument = (selectableIds: string[]) => {
    soundEngine.playClick();
    const allSelected =
      selectableIds.length > 0 &&
      selectableIds.every((id) => selectedSet.has(id));
    if (allSelected) {
      const toRemove = new Set(selectableIds);
      onChangeSelected(selectedTopicIds.filter((id) => !toRemove.has(id)));
    } else {
      const merged = new Set(selectedTopicIds);
      for (const id of selectableIds) merged.add(id);
      onChangeSelected(Array.from(merged));
    }
  };

  const toggleExpandDoc = (docId: string) => {
    soundEngine.playClick();
    setExpandedDocIds((prev) => ({ ...prev, [docId]: !prev[docId] }));
  };

  const anyExpanded = useMemo(
    () => docGroups.some((g) => expandedDocIds[g.doc.id]),
    [docGroups, expandedDocIds]
  );

  const toggleExpandAll = () => {
    soundEngine.playClick();
    const nextVal = !anyExpanded;
    const next: Record<string, boolean> = {};
    for (const g of docGroups) {
      next[g.doc.id] = nextVal;
    }
    setExpandedDocIds(next);
  };

  const activeBgClass =
    accent === 'coral' ? 'bg-[#FFF1F3]' : 'bg-[#EFF6FF]';
  const activeCheckClass =
    accent === 'coral' ? 'text-[#F43F5E]' : 'text-[#2563EB]';
  const badgeActiveClass =
    accent === 'coral'
      ? 'bg-[#FFE4E6] text-[#BE123C]'
      : 'bg-[#EFF6FF] text-[#1D4ED8]';

  return (
    <div className="space-y-3">
      {/* Header + Selected Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-1.5 text-sm font-black text-[#18181B]">
          <Layers className={`h-4 w-4 ${activeCheckClass}`} />
          1. Chọn Tài Liệu / Chương
        </h2>
        <span
          data-testid="selected-topics-badge"
          className={`rounded-full border-2 border-[#18181B] px-2.5 py-0.5 text-[11px] font-black ${
            selectedTopicIds.length > 0
              ? badgeActiveClass
              : 'bg-[#FEF3C7] text-[#92400E]'
          }`}
        >
          {selectedTopicIds.length > 0
            ? `Đã chọn ${selectedTopicIds.length} chương/mục`
            : 'Chưa chọn chương nào'}
        </span>
      </div>

      {/* Search + Quick Actions */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#52525B]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm tên file PDF hoặc tên chương..."
            data-testid="picker-search-input"
            className="w-full rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] py-2 pl-8 pr-3 text-xs font-semibold text-[#18181B] placeholder-[#71717A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>

        <div className="flex flex-wrap gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onChangeSelected([]);
            }}
            data-testid="picker-clear-all-btn"
            className="rounded-lg border-2 border-[#18181B] bg-white px-2.5 py-1 font-extrabold text-[#18181B] hover:bg-[#F4F4F5]"
          >
            Bỏ chọn hết
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onChangeSelected(allSelectableIds);
            }}
            data-testid="picker-select-all-btn"
            className="rounded-lg border-2 border-[#18181B] bg-[#FFFDF7] px-2.5 py-1 font-extrabold text-[#18181B] hover:bg-[#EFF6FF]"
          >
            Chọn tất cả
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onChangeSelected(
                topics
                  .filter((t) => t.priorityTag === 'high_yield')
                  .map((t) => t.id)
              );
            }}
            className="rounded-lg border-2 border-[#18181B] bg-[#FEF3C7] px-2.5 py-1 font-extrabold text-[#92400E]"
          >
            Hay ra thi
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onChangeSelected(
                topics
                  .filter((t) => t.priorityTag === 'trap_heavy')
                  .map((t) => t.id)
              );
            }}
            className="rounded-lg border-2 border-[#18181B] bg-[#FFE4E6] px-2.5 py-1 font-extrabold text-[#BE123C]"
          >
            Bẫy dễ sai
          </button>
          <button
            type="button"
            onClick={toggleExpandAll}
            className="ml-auto rounded-lg border-2 border-[#18181B] bg-[#F4F4F5] px-2.5 py-1 font-bold text-[#18181B] hover:bg-white"
          >
            {anyExpanded ? 'Thu gọn hết' : 'Mở hết file'}
          </button>
        </div>
      </div>

      {/* Collapsible File -> Chapter List */}
      <div
        data-testid="document-chapter-picker-list"
        className={`${maxHeightClass} space-y-2.5 overflow-y-auto pr-1`}
      >
        {filteredGroups.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-[#D4D4D8] bg-[#FFFDF7] p-6 text-center text-xs font-semibold text-[#52525B]">
            Không tìm thấy tài liệu hoặc chương khớp &quot;{searchQuery}&quot;.
          </div>
        ) : (
          filteredGroups.map((group) => {
            const selectedInDocCount = group.selectableIds.filter((id) =>
              selectedSet.has(id)
            ).length;
            const allInDocSelected =
              group.selectableIds.length > 0 &&
              selectedInDocCount === group.selectableIds.length;
            const partialInDocSelected =
              selectedInDocCount > 0 && !allInDocSelected;

            const isExpanded =
              Boolean(searchQuery.trim()) ||
              Boolean(expandedDocIds[group.doc.id]);

            return (
              <div
                key={group.doc.id}
                data-testid={`picker-doc-${group.doc.id}`}
                className={`overflow-hidden rounded-2xl border-2 transition ${
                  selectedInDocCount > 0
                    ? `border-[#18181B] ${activeBgClass} shadow-tactile-sm`
                    : 'border-[#18181B] bg-[#FFFDF7]'
                }`}
              >
                {/* File Header Row */}
                <div className="flex items-center justify-between gap-2 p-3">
                  <button
                    type="button"
                    onClick={() => toggleDocument(group.selectableIds)}
                    data-testid={`picker-doc-toggle-${group.doc.id}`}
                    className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                  >
                    {allInDocSelected ? (
                      <CheckSquare
                        className={`mt-0.5 h-4 w-4 shrink-0 ${activeCheckClass}`}
                      />
                    ) : partialInDocSelected ? (
                      <MinusSquare
                        className={`mt-0.5 h-4 w-4 shrink-0 ${activeCheckClass}`}
                      />
                    ) : (
                      <Square className="mt-0.5 h-4 w-4 shrink-0 text-[#71717A]" />
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded border border-[#18181B] bg-white px-1.5 py-0.5 font-mono text-[10px] font-black uppercase text-[#18181B]">
                          <FileText className="h-2.5 w-2.5" />
                          {group.doc.fileType}
                        </span>
                        <span className="truncate text-xs font-black text-[#18181B]">
                          {group.doc.title}
                        </span>
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] font-bold text-[#52525B]">
                        {selectedInDocCount > 0
                          ? `Đã chọn ${selectedInDocCount}/${group.selectableIds.length} chương · `
                          : `${group.selectableIds.length} chương · `}
                        {group.totalQuestions} câu
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleExpandDoc(group.doc.id)}
                    aria-label={
                      isExpanded
                        ? `Thu gọn ${group.doc.title}`
                        : `Mở chương trong ${group.doc.title}`
                    }
                    data-testid={`picker-doc-expand-${group.doc.id}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border-2 border-[#18181B] bg-white px-2.5 py-1.5 text-[11px] font-black text-[#18181B] hover:bg-[#F4F4F5]"
                  >
                    <span>{isExpanded ? 'Ẩn' : 'Chọn chương'}</span>
                    {isExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {/* Expandable Chapters inside this File */}
                {isExpanded ? (
                  <div className="space-y-1.5 border-t-2 border-[#18181B] bg-white p-2.5">
                    {group.docTopics.map((topic) => {
                      const checked = selectedSet.has(topic.id);
                      const badge = PRIORITY_BADGE[topic.priorityTag];
                      const count = questionCountByBucket.get(topic.id) ?? 0;

                      return (
                        <button
                          key={topic.id}
                          type="button"
                          onClick={() => toggleItem(topic.id)}
                          data-testid={`picker-topic-${topic.id}`}
                          className={`flex w-full items-start justify-between gap-2 rounded-xl border-2 p-2.5 text-left text-xs transition ${
                            checked
                              ? `border-[#18181B] ${activeBgClass} text-[#18181B]`
                              : 'border-[#E4E4E7] bg-[#FFFDF7] text-[#3F3F46] hover:border-[#18181B]'
                          }`}
                        >
                          <div className="flex min-w-0 items-start gap-2">
                            {checked ? (
                              <CheckSquare
                                className={`mt-0.5 h-4 w-4 shrink-0 ${activeCheckClass}`}
                              />
                            ) : (
                              <Square className="mt-0.5 h-4 w-4 shrink-0 text-[#71717A]" />
                            )}
                            <div className="min-w-0">
                              <div className="font-bold text-[#18181B]">
                                {topic.title}
                              </div>
                              <span
                                className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-black ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] font-black text-[#52525B]">
                            {count} câu
                          </span>
                        </button>
                      );
                    })}

                    {group.unassignedCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => toggleItem(group.unassignedKey)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl border-2 p-2.5 text-left text-xs transition ${
                          selectedSet.has(group.unassignedKey)
                            ? `border-[#18181B] ${activeBgClass} text-[#18181B]`
                            : 'border-[#E4E4E7] bg-[#FFFDF7] text-[#3F3F46] hover:border-[#18181B]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {selectedSet.has(group.unassignedKey) ? (
                            <CheckSquare
                              className={`h-4 w-4 shrink-0 ${activeCheckClass}`}
                            />
                          ) : (
                            <Square className="h-4 w-4 shrink-0 text-[#71717A]" />
                          )}
                          <span className="font-bold text-[#18181B]">
                            Câu hỏi tổng hợp từ tài liệu này
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] font-black text-[#52525B]">
                          {group.unassignedCount} câu
                        </span>
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>

      {hideEmptyDocs && emptyDocCount > 0 ? (
        <button
          type="button"
          data-testid="toggle-empty-docs-btn"
          onClick={() => {
            soundEngine.playClick();
            setShowEmptyDocs((prev) => !prev);
          }}
          className="w-full rounded-xl border-2 border-dashed border-[#D4D4D8] bg-[#FFFDF7] px-3 py-1.5 text-[11px] font-bold text-[#52525B] transition hover:border-[#18181B] hover:text-[#18181B]"
        >
          {showEmptyDocs
            ? 'Ẩn tài liệu 0 câu'
            : `Hiện ${emptyDocCount} tài liệu chưa có câu hỏi`}
        </button>
      ) : null}
    </div>
  );
}

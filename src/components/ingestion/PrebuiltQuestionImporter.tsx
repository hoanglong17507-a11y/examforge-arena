'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileJson2,
  FolderPlus,
  Loader2,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import { db } from '@/lib/db/dexie';
import { useSafeLiveQuery } from '@/lib/db/hooks';
import {
  ALL_COURSES_ID,
  getActiveCourses,
  UNASSIGNED_COURSE_ID,
} from '@/lib/engine/courseManager';
import { useArena } from '@/components/providers/ArenaProvider';
import {
  EXTERNAL_AI_PROMPT_TEMPLATE,
  parsePrebuiltQuestionsInput,
  SAMPLE_PREBUILT_JSON,
  saveImportedQuestionSet,
  upsertPrebuiltDocumentInPlace,
} from '@/lib/import/prebuiltQuestionParser';
import { AcademicMarkdown } from '@/components/academic/AcademicMarkdown';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { soundEngine } from '@/lib/audio/soundEngine';

const DC_PACK_TITLE = 'Mạch Điện DC — 6 Chương Trọng Tâm (Ch.3 → Ch.8)';
const DC_PACK_URL = '/packs/dc-circuits-ch3-ch8.json';

interface PrebuiltQuestionImporterProps {
  onImportSuccess?: (summary: {
    documentId: string;
    topicCount: number;
    questionCount: number;
  }) => void;
}

export function PrebuiltQuestionImporter({
  onImportSuccess,
}: PrebuiltQuestionImporterProps) {
  const { activeCourseId } = useArena();
  const userStats = useSafeLiveQuery(
    () => db.userStats.get('singleton'),
    [],
    undefined
  );
  const courses = useMemo(() => getActiveCourses(userStats), [userStats]);
  const documents = useSafeLiveQuery(
    () => db.documents.orderBy('createdAt').reverse().toArray(),
    [],
    []
  );
  const topics = useSafeLiveQuery(
    () => db.topics.orderBy('orderIndex').toArray(),
    [],
    []
  );

  const [rawInput, setRawInput] = useState('');
  const [targetMode, setTargetMode] = useState<'new' | 'existing'>('new');
  const [newDocumentTitle, setNewDocumentTitle] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedDocId, setSelectedDocId] = useState('');
  const [selectedTopicId, setSelectedTopicId] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [installingPack, setInstallingPack] = useState(false);
  const [lastImportedDocId, setLastImportedDocId] = useState<string | null>(
    null
  );
  const [saveFeedback, setSaveFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const revokeTimersRef = useRef<number[]>([]);

  useEscapeKey(showPreviewModal, () => setShowPreviewModal(false));

  useEffect(() => {
    const revokeTimers = revokeTimersRef.current;
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      for (const timer of revokeTimers) {
        window.clearTimeout(timer);
      }
    };
  }, []);

  const parsed = useMemo(() => {
    if (!rawInput.trim()) return null;
    return parsePrebuiltQuestionsInput(rawInput);
  }, [rawInput]);

  const effectiveCourseId = useMemo(() => {
    if (selectedCourseId && courses.some((c) => c.id === selectedCourseId)) {
      return selectedCourseId;
    }
    if (
      activeCourseId !== ALL_COURSES_ID &&
      activeCourseId !== UNASSIGNED_COURSE_ID &&
      courses.some((c) => c.id === activeCourseId)
    ) {
      return activeCourseId;
    }
    return '';
  }, [selectedCourseId, activeCourseId, courses]);

  const effectiveDocId = useMemo(() => {
    if (selectedDocId && documents.some((d) => d.id === selectedDocId)) {
      return selectedDocId;
    }
    return documents[0]?.id ?? '';
  }, [documents, selectedDocId]);

  const docTopics = useMemo(
    () => topics.filter((t) => t.documentId === effectiveDocId),
    [topics, effectiveDocId]
  );

  const existingDcPack = useMemo(
    () => documents.find((d) => d.title === DC_PACK_TITLE),
    [documents]
  );

  const handleInstallDcPack = async () => {
    soundEngine.playPowerUp();
    setInstallingPack(true);
    setSaveFeedback(null);
    try {
      const response = await fetch(DC_PACK_URL);
      if (!response.ok) {
        throw new Error(`Không tải được gói câu hỏi (HTTP ${response.status}).`);
      }
      const rawText = await response.text();
      const packParsed = parsePrebuiltQuestionsInput(rawText);
      if (packParsed.validItems.length === 0) {
        throw new Error(
          packParsed.errors[0]?.message ?? 'Gói câu hỏi không có câu hợp lệ.'
        );
      }
      if (existingDcPack) {
        const res = await upsertPrebuiltDocumentInPlace({
          documentId: existingDcPack.id,
          parsed: packParsed,
        });
        soundEngine.playCorrect(3);
        setLastImportedDocId(res.documentId);
        setSaveFeedback({
          type: 'success',
          message: `Đã cập nhật tại chỗ ${res.questionCount} câu Bản Chất (${res.topicCount} chương)${res.preservedEditedCount > 0 ? ` · giữ nguyên ${res.preservedEditedCount} câu bạn tự sửa` : ''} — giữ trọn tiến độ & kích hoạt đồng bộ Cloud.`,
        });
        onImportSuccess?.(res);
      } else {
        const res = await saveImportedQuestionSet({
          parsed: packParsed,
          targetMode: 'new',
          newDocumentTitle: packParsed.detectedTitle ?? DC_PACK_TITLE,
          courseId: effectiveCourseId || undefined,
        });
        soundEngine.playCorrect(3);
        setLastImportedDocId(res.documentId);
        setSaveFeedback({
          type: 'success',
          message: `Đã cài xong ${res.questionCount} câu hỏi Bản Chất và ${res.topicCount} chương mới (Mạch Điện DC Ch.3 → Ch.8) vào Kho & kích hoạt đồng bộ Cloud.`,
        });
        onImportSuccess?.(res);
      }
    } catch (err) {
      soundEngine.playWrong();
      setSaveFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Không thể cài bộ đề Mạch Điện DC.',
      });
    } finally {
      setInstallingPack(false);
    }
  };

  const handleDownloadSample = () => {
    soundEngine.playClick();
    const blob = new Blob([SAMPLE_PREBUILT_JSON], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'examforge_mau_bo_de.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    const timer = window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    revokeTimersRef.current.push(timer);
  };

  const handleCopyPrompt = async () => {
    soundEngine.playClick();
    try {
      await navigator.clipboard.writeText(EXTERNAL_AI_PROMPT_TEMPLATE);
      setCopiedPrompt(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedPrompt(false);
        copyTimerRef.current = null;
      }, 2200);
    } catch {
      setSaveFeedback({
        type: 'error',
        message: 'Trình duyệt chặn truy cập clipboard. Hãy thử lại.',
      });
    }
  };

  const handleFileUpload = async (file: File | null | undefined) => {
    if (!file) return;
    soundEngine.playClick();
    setSaveFeedback(null);
    const text = await file.text();
    setRawInput(text);
    if (!newDocumentTitle.trim()) {
      setNewDocumentTitle(file.name.replace(/\.[^.]+$/, ''));
    }
  };

  const handleSaveImport = async () => {
    if (!parsed || parsed.validItems.length === 0) return;
    soundEngine.playPowerUp();
    setSaving(true);
    setSaveFeedback(null);
    try {
      const res = await saveImportedQuestionSet({
        parsed,
        targetMode,
        newDocumentTitle: newDocumentTitle.trim() || parsed.detectedTitle,
        courseId: targetMode === 'new' ? effectiveCourseId || undefined : undefined,
        existingDocumentId:
          targetMode === 'existing' ? effectiveDocId : undefined,
        existingTopicId:
          targetMode === 'existing' ? selectedTopicId || undefined : undefined,
      });
      soundEngine.playCorrect(3);
      setLastImportedDocId(res.documentId);
      setShowPreviewModal(false);
      setRawInput('');
      setNewDocumentTitle('');
      setSaveFeedback({
        type: 'success',
        message: `Đã lưu ${res.questionCount} câu hỏi${res.topicCount > 0 ? ` và tạo ${res.topicCount} chương mới` : ''} vào Kho & kích hoạt đồng bộ Cloud.`,
      });
      onImportSuccess?.(res);
    } catch (err) {
      soundEngine.playWrong();
      setSaveFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Không thể lưu bộ câu hỏi.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-4 rounded-3xl border-2 border-[#18181B] bg-white p-5 shadow-tactile">
      {/* Header + 2 quick utility buttons */}
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div className="flex items-start gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#FEF3C7] text-[#B45309] shadow-tactile-sm">
            <FileJson2 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-black text-[#18181B]">
              Nhập Bộ Câu Hỏi Có Sẵn (0 Token AI)
            </h2>
            <p className="text-xs font-medium text-[#52525B]">
              Nạp trực tiếp file <code className="font-mono font-bold">.json</code>{' '}
              hoặc văn bản <code className="font-mono font-bold">.md</code> chuẩn — kiểm tra lỗi cú pháp, phục hồi LaTeX và xem trước KaTeX trước khi lưu.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleDownloadSample}
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] px-3 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm hover:bg-[#EFF6FF]"
          >
            <Download className="h-3.5 w-3.5 text-[#2563EB]" />
            Tải file JSON mẫu
          </button>
          <button
            type="button"
            onClick={() => void handleCopyPrompt()}
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#EDE9FE] px-3 py-2 text-xs font-black text-[#5B21B6] shadow-tactile-sm hover:brightness-95"
          >
            {copiedPrompt ? (
              <Check className="h-3.5 w-3.5 text-[#059669]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedPrompt ? 'Đã copy Prompt!' : 'Copy Prompt tạo file chuẩn'}
          </button>
        </div>
      </div>

      {/* Built-in Verified Pack: EE3706 DC Circuits Ch.3 -> Ch.8 */}
      <div
        data-testid="prebuilt-dc-circuits-pack"
        className="flex flex-col justify-between gap-3 rounded-2xl border-2 border-[#18181B] bg-gradient-to-r from-[#EFF6FF] via-[#FFFDF7] to-[#ECFDF5] p-4 shadow-tactile-sm md:flex-row md:items-center"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-lg border border-[#18181B] bg-[#FDE047] px-2 py-0.5 text-[10px] font-black uppercase text-[#18181B]">
              <Sparkles className="h-3 w-3" />
              Gói sẵn 0 Token
            </span>
            {existingDcPack ? (
              <span className="inline-flex items-center gap-1 rounded-lg border border-[#059669] bg-[#D1FAE5] px-2 py-0.5 text-[10px] font-black text-[#065F46]">
                <CheckCircle2 className="h-3 w-3" />
                Đã có trong kho
              </span>
            ) : null}
          </div>
          <h3 className="text-sm font-black text-[#18181B] sm:text-base">
            {DC_PACK_TITLE}
          </h3>
          <p className="text-xs font-medium text-[#52525B]">
            <strong>108 câu hỏi</strong> (18 câu/chương) bám sát slide EE3706 ĐHBK HN: Nodal/Mesh, Định lý mạch, Op-Amp, Tụ &amp; Cuộn, RC/RL bậc 1, RLC bậc 2 · Đủ 4 dạng bài, công thức SI, bẫy phòng thi &amp; kiểm tra Feynman.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={DC_PACK_URL}
            download="dc-circuits-ch3-ch8.json"
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm hover:bg-[#F4F4F5]"
          >
            <Download className="h-3.5 w-3.5 text-[#2563EB]" />
            Tải file .json
          </a>
          <button
            type="button"
            data-testid="install-dc-pack-btn"
            disabled={installingPack || saving}
            onClick={() => void handleInstallDcPack()}
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#10B981] px-3.5 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm transition hover:brightness-105 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-60"
          >
            {installingPack ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            {installingPack
              ? 'Đang cập nhật 108 câu...'
              : existingDcPack
                ? 'Cập nhật 108 câu Bản Chất (giữ tiến độ)'
                : 'Cài Ngay 6 Chương (108 Câu · 0 Token)'}
          </button>
          {existingDcPack ? (
            <Link
              href={`/lobby?doc=${encodeURIComponent(existingDcPack.id)}`}
              className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#2563EB] px-3 py-2 text-xs font-black text-white shadow-tactile-sm hover:brightness-105"
            >
              Vào Sảnh Đấu
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : null}
        </div>
      </div>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Upload & Paste */}
        <div className="space-y-3 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.md,.markdown,.txt"
              onChange={(e) => {
                void handleFileUpload(e.target.files?.[0]);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#EFF6FF] px-3 py-2 text-xs font-black text-[#1D4ED8] hover:brightness-95"
            >
              <UploadCloud className="h-4 w-4" />
              Chọn tệp .json / .md / .txt
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setRawInput(SAMPLE_PREBUILT_JSON);
                  if (!newDocumentTitle.trim()) {
                    setNewDocumentTitle('Bộ đề mẫu Vật Lý & Giải Tích');
                  }
                }}
                className="text-xs font-bold text-[#2563EB] hover:underline"
              >
                Dán thử JSON mẫu
              </button>
              {rawInput.trim() ? (
                <button
                  type="button"
                  onClick={() => {
                    setRawInput('');
                    setSaveFeedback(null);
                  }}
                  className="text-xs font-bold text-[#E11D48] hover:underline"
                >
                  Xóa nội dung
                </button>
              ) : null}
            </div>
          </div>

          <textarea
            rows={10}
            value={rawInput}
            onChange={(e) => {
              setRawInput(e.target.value);
              setSaveFeedback(null);
            }}
            placeholder={`Dán nội dung JSON (từ ChatGPT/Gemini Web) hoặc Markdown có cấu trúc vào đây...\n\nVí dụ Markdown nhanh:\n## Chương 1: Động lực học\n### Câu 1: Một vật khối lượng $m = 2\\,\\text{kg}$...\nA. $10\\,\\text{N}$\nB. $20\\,\\text{N}$\nĐáp án: B\nGiải thích: $F = m \\cdot a$`}
            className="w-full rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-3 font-mono text-xs text-[#18181B] placeholder:font-sans placeholder:text-[#71717A] focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        {/* Right: Target & Validation */}
        <div className="flex flex-col justify-between space-y-4 rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4 lg:col-span-5">
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-black text-[#18181B]">
              <FolderPlus className="h-4 w-4 text-[#059669]" />
              <span>Đích lưu bộ câu hỏi</span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setTargetMode('new');
                }}
                className={`rounded-xl border-2 border-[#18181B] px-3 py-2 text-left text-xs font-black transition ${
                  targetMode === 'new'
                    ? 'bg-[#D1FAE5] text-[#065F46] shadow-tactile-sm'
                    : 'bg-white text-[#52525B]'
                }`}
              >
                Tạo tài liệu / chương mới tự động
              </button>
              <button
                type="button"
                disabled={documents.length === 0}
                onClick={() => {
                  soundEngine.playClick();
                  setTargetMode('existing');
                }}
                className={`rounded-xl border-2 border-[#18181B] px-3 py-2 text-left text-xs font-black transition disabled:opacity-50 ${
                  targetMode === 'existing'
                    ? 'bg-[#DBEAFE] text-[#1E40AF] shadow-tactile-sm'
                    : 'bg-white text-[#52525B]'
                }`}
              >
                Thêm vào môn / chương có sẵn
              </button>
            </div>

            {targetMode === 'new' ? (
              <div className="space-y-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#52525B]">
                    Tên bộ đề mới (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={newDocumentTitle}
                    onChange={(e) => setNewDocumentTitle(e.target.value)}
                    placeholder={
                      parsed?.detectedTitle ?? 'VD: Đề cương Vật lý Đại cương 2'
                    }
                    className="w-full rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs font-bold text-[#18181B] focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                {courses.length > 0 ? (
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#52525B]">
                      Gắn vào môn học
                    </label>
                    <select
                      value={effectiveCourseId}
                      onChange={(e) => setSelectedCourseId(e.target.value)}
                      className="w-full rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs font-bold text-[#18181B]"
                    >
                      <option value="">Chưa phân môn</option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="space-y-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#52525B]">
                    Chọn tài liệu / môn học
                  </label>
                  <select
                    value={effectiveDocId}
                    onChange={(e) => {
                      setSelectedDocId(e.target.value);
                      setSelectedTopicId('');
                    }}
                    className="w-full rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs font-bold text-[#18181B]"
                  >
                    {documents.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#52525B]">
                    Chọn chương đích
                  </label>
                  <select
                    value={selectedTopicId}
                    onChange={(e) => setSelectedTopicId(e.target.value)}
                    className="w-full rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs font-bold text-[#18181B]"
                  >
                    <option value="">Tự tạo / ghép chương theo file</option>
                    {docTopics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Parse Validation Box */}
            {parsed ? (
              <div className="space-y-2 rounded-xl border-2 border-[#18181B] bg-white p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-black text-[#065F46]">
                    <CheckCircle2 className="h-4 w-4 text-[#059669]" />
                    {parsed.validItems.length} câu hợp lệ
                  </span>
                  <span className="rounded-md border border-[#18181B] bg-[#FFFDF7] px-2 py-0.5 font-mono text-[10px] font-bold text-[#52525B]">
                    {parsed.format.toUpperCase()} · {parsed.detectedTopics.length}{' '}
                    chương
                  </span>
                </div>

                {parsed.errors.length > 0 ? (
                  <div className="max-h-28 space-y-1 overflow-y-auto rounded-lg border border-[#FCA5A5] bg-[#FFE4E6] p-2 text-[11px] font-bold text-[#9F1239]">
                    {parsed.errors.map((err, idx) => (
                      <div key={idx} className="flex items-start gap-1">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>
                          {err.line ? `Dòng ${err.line}: ` : ''}
                          {err.message}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#D4D4D8] bg-white p-3 text-center text-xs font-medium text-[#71717A]">
                Chờ dán nội dung hoặc chọn file để kiểm tra KaTeX &amp; schema...
              </div>
            )}
          </div>

          <div className="space-y-2">
            <button
              type="button"
              disabled={!parsed || parsed.validItems.length === 0}
              onClick={() => {
                soundEngine.playClick();
                setShowPreviewModal(true);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs font-black text-[#18181B] hover:bg-[#EFF6FF] disabled:opacity-50"
            >
              <Eye className="h-4 w-4 text-[#2563EB]" />
              Xem trước KaTeX ({parsed?.validItems.length ?? 0} câu)
            </button>

            <button
              type="button"
              disabled={!parsed || parsed.validItems.length === 0 || saving}
              onClick={() => void handleSaveImport()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#18181B] bg-[#10B981] px-4 py-3 text-sm font-black text-[#18181B] shadow-tactile transition hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {saving
                ? 'Đang lưu & đồng bộ Cloud...'
                : `Lưu ${parsed?.validItems.length ?? 0} câu vào Kho`}
            </button>
          </div>
        </div>
      </div>

      {saveFeedback ? (
        <div
          className={`flex items-start gap-2 rounded-2xl border-2 border-[#18181B] p-3 text-xs font-bold ${
            saveFeedback.type === 'success'
              ? 'bg-[#D1FAE5] text-[#065F46]'
              : 'bg-[#FFE4E6] text-[#9F1239]'
          }`}
        >
          {saveFeedback.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <div className="flex flex-1 flex-wrap items-center justify-between gap-2">
            <span>{saveFeedback.message}</span>
            {saveFeedback.type === 'success' ? (
              <Link
                href={
                  lastImportedDocId
                    ? `/lobby?doc=${encodeURIComponent(lastImportedDocId)}`
                    : '/lobby'
                }
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#18181B] bg-white px-2.5 py-1 text-[11px] font-black text-[#065F46] hover:bg-[#ECFDF5]"
              >
                Vào Sảnh Đấu
                <ArrowRight className="h-3 w-3" />
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* KaTeX Preview Modal */}
      {showPreviewModal && parsed ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/65 p-3 backdrop-blur-sm sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Xem trước công thức KaTeX bộ câu hỏi"
        >
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-2 border-[#18181B] bg-[#FFFDF7] shadow-2xl">
            <div className="flex items-center justify-between border-b-2 border-[#18181B] bg-white px-4 py-3">
              <div>
                <h3 className="text-sm font-black text-[#18181B] sm:text-base">
                  Xem Trước KaTeX ({parsed.validItems.length} câu hợp lệ)
                </h3>
                <p className="text-[11px] font-medium text-[#52525B]">
                  Công thức đã được khôi phục qua{' '}
                  <code className="font-mono">sanitizeLatexInJson()</code>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                aria-label="Đóng xem trước"
                className="rounded-xl border-2 border-[#18181B] bg-white p-1.5 text-[#18181B] hover:bg-[#F4F4F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {parsed.validItems.map((item, idx) => (
                <div
                  key={idx}
                  className="space-y-2 rounded-2xl border-2 border-[#18181B] bg-white p-3.5 text-xs shadow-tactile-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-lg border border-[#18181B] bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-black text-[#1D4ED8]">
                      Câu {idx + 1} · {item.topicTitle}
                    </span>
                    <span className="font-mono text-[10px] font-bold text-[#52525B]">
                      {item.type} · Mức {item.difficulty}
                    </span>
                  </div>

                  <AcademicMarkdown content={item.stemLatex} />

                  {item.options.length > 0 ? (
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {item.options.map((opt) => {
                        const isRight = item.correctOptionIds.includes(opt.id);
                        return (
                          <div
                            key={opt.id}
                            className={`rounded-xl border px-2.5 py-1.5 ${
                              isRight
                                ? 'border-[#059669] bg-[#D1FAE5] font-bold text-[#065F46]'
                                : 'border-[#D4D4D8] bg-[#FFFDF7]'
                            }`}
                          >
                            <span className="mr-1 font-mono font-black">
                              {opt.id}.
                            </span>
                            <AcademicMarkdown
                              content={opt.contentLatex}
                              showWarningBadge={false}
                              className="inline"
                            />
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#059669] bg-[#D1FAE5] px-3 py-1.5 font-bold text-[#065F46]">
                      Đáp án điền nhanh:{' '}
                      {item.numericValue ?? item.acceptedTexts.join(', ')}
                      {item.unit ? ` ${item.unit}` : ''}
                    </div>
                  )}

                  <div className="rounded-xl border border-[#D4D4D8] bg-[#FFFDF7] p-2.5">
                    <div className="mb-1 text-[10px] font-black uppercase text-[#52525B]">
                      Lời giải chi tiết
                    </div>
                    <AcademicMarkdown
                      content={item.stepByStepSolutionLatex}
                      showWarningBadge={false}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t-2 border-[#18181B] bg-white px-4 py-3">
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="rounded-xl border-2 border-[#18181B] bg-white px-4 py-2 text-xs font-black text-[#18181B]"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveImport()}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#10B981] px-4 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm"
              >
                <CheckCircle2 className="h-4 w-4" />
                Xác nhận lưu {parsed.validItems.length} câu
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileText,
  Loader2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { db } from '@/lib/db/dexie';
import { renderPdfPageToCanvas } from '@/lib/ai/pdfRenderer';
import { downloadPdfBlobFromSupabase } from '@/lib/cloud/syncEngine';
import { AcademicMarkdown } from '@/components/academic/AcademicMarkdown';
import type { DocumentRecord, TopicRecord } from '@/types/arena';

interface PdfSourceDrawerProps {
  isOpen: boolean;
  documentId: string;
  topicId: string;
  initialPage?: number;
  sectionTitle?: string;
  onClose: () => void;
}

export function PdfSourceDrawer({
  isOpen,
  documentId,
  topicId,
  initialPage = 1,
  sectionTitle,
  onClose,
}: PdfSourceDrawerProps) {
  const [docRecord, setDocRecord] = useState<DocumentRecord | null>(null);
  const [topicRecord, setTopicRecord] = useState<TopicRecord | null>(null);
  const [pdfData, setPdfData] = useState<ArrayBuffer | null>(null);
  const [pageNumber, setPageNumber] = useState(Math.max(1, initialPage));
  const [totalPages, setTotalPages] = useState(1);
  const [scale, setScale] = useState(1.25);
  const [loading, setLoading] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPageNumber(Math.max(1, initialPage || 1));
    setRenderError(null);
    let cancelled = false;

    const loadMeta = async () => {
      setLoading(true);
      try {
        const [doc, topic, blob] = await Promise.all([
          db.documents.get(documentId),
          db.topics.get(topicId),
          db.pdfBlobs.where('documentId').equals(documentId).first(),
        ]);
        if (cancelled) return;
        setDocRecord(doc ?? null);
        setTopicRecord(topic ?? null);
        let resolvedBuffer = blob?.data ?? null;
        if (!resolvedBuffer && doc?.storagePath) {
          resolvedBuffer = await downloadPdfBlobFromSupabase(
            doc.storagePath,
            doc.id,
            doc.fileName
          );
        }
        if (cancelled) return;
        setPdfData(resolvedBuffer);
        if (doc) setTotalPages(Math.max(1, doc.pageCount));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadMeta();
    return () => {
      cancelled = true;
    };
  }, [isOpen, documentId, topicId, initialPage]);

  useEffect(() => {
    if (!isOpen || !pdfData || !canvasRef.current) return;
    let cancelled = false;
    setRenderError(null);

    const draw = async () => {
      if (!canvasRef.current) return;
      try {
        const info = await renderPdfPageToCanvas(
          pdfData,
          pageNumber,
          canvasRef.current,
          scale
        );
        if (!cancelled) {
          setTotalPages(info.totalPages);
        }
      } catch (err) {
        if (!cancelled) {
          setRenderError(
            err instanceof Error
              ? err.message
              : 'Không thể render trang PDF này.'
          );
        }
      }
    };

    void draw();
    return () => {
      cancelled = true;
    };
  }, [isOpen, pdfData, pageNumber, scale]);

  return (
    <AnimatePresence>
      {isOpen ? (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Xem trang tài liệu gốc"
        >
          <div
            className="hidden flex-1 sm:block"
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            data-testid="pdf-source-drawer"
            className="flex h-full w-full flex-col border-l border-arena-border bg-arena-surface shadow-2xl sm:max-w-xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-arena-border px-4 py-3.5">
              <div className="min-w-0 flex-1 pr-2">
                <div className="flex items-center gap-2 text-xs font-bold text-sky-300">
                  <FileText className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {docRecord?.fileName ?? 'Tài liệu tham chiếu'}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-slate-400">
                  Trang {pageNumber}
                  {sectionTitle ? ` · ${sectionTitle}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng xem nguồn PDF"
                className="rounded-xl p-2 text-slate-300 hover:bg-arena-elevated hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Controls if real PDF binary exists */}
            {pdfData ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-arena-border bg-arena-canvas/60 px-4 py-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pageNumber <= 1}
                    onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                    aria-label="Trang trước"
                    className="rounded-lg border border-arena-border bg-arena-surface p-1.5 text-slate-200 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="font-mono text-xs font-bold text-white">
                    Trang {pageNumber} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={pageNumber >= totalPages}
                    onClick={() =>
                      setPageNumber((p) => Math.min(totalPages, p + 1))
                    }
                    aria-label="Trang sau"
                    className="rounded-lg border border-arena-border bg-arena-surface p-1.5 text-slate-200 disabled:opacity-40"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setScale((s) => Math.max(0.75, s - 0.2))}
                    aria-label="Thu nhỏ"
                    className="rounded-lg border border-arena-border bg-arena-surface p-1.5 text-slate-200"
                  >
                    <ZoomOut className="h-4 w-4" />
                  </button>
                  <span className="font-mono text-[11px] text-slate-300">
                    {Math.round(scale * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setScale((s) => Math.min(2.2, s + 0.2))}
                    aria-label="Phóng to"
                    className="rounded-lg border border-arena-border bg-arena-surface p-1.5 text-slate-200"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : null}

            {/* Body */}
            <div className="flex-1 overflow-auto bg-arena-canvas/70 p-4">
              {loading ? (
                <div className="flex h-48 items-center justify-center gap-2 text-xs text-slate-300">
                  <Loader2 className="h-4 w-4 animate-spin text-arena-electric" />
                  Đang tải trang nguồn...
                </div>
              ) : pdfData ? (
                <div className="flex flex-col items-center">
                  {renderError ? (
                    <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-200">
                      {renderError}
                    </div>
                  ) : (
                    <canvas
                      ref={canvasRef}
                      className="max-w-full rounded-lg border border-arena-border bg-white shadow-lg"
                    />
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl border border-sky-500/35 bg-sky-950/25 p-4 text-xs leading-relaxed text-sky-100">
                    <div className="mb-1.5 flex items-center gap-2 font-bold text-sky-300">
                      <BookOpen className="h-4 w-4" />
                      Trích Dẫn Nguồn Học Thuật ({docRecord?.fileType === 'demo' ? 'Bộ Đề Demo' : 'Tài liệu Text/Markdown'})
                    </div>
                    <p>
                      <strong>Tài liệu:</strong> {docRecord?.title ?? 'Giáo trình gốc'}
                    </p>
                    <p>
                      <strong>Vị trí:</strong> Trang {pageNumber}
                      {sectionTitle ? ` · ${sectionTitle}` : ''}
                    </p>
                    <p className="mt-2 text-slate-300">
                      {docRecord?.fileType === 'demo'
                        ? 'Với các file PDF do bạn tự tải lên ở Thư viện, khung này sẽ render trực tiếp ảnh trang PDF gốc bằng PDF.js và nhảy thẳng tới đúng trang.'
                        : 'Tài liệu dạng văn bản/ảnh lưu tóm tắt chương mục dưới đây.'}
                    </p>
                  </div>

                  {topicRecord ? (
                    <div className="space-y-3 rounded-xl border border-arena-border bg-arena-surface p-4">
                      <h3 className="text-sm font-bold text-white">
                        {topicRecord.title}
                      </h3>
                      <p className="text-xs text-slate-300">
                        {topicRecord.summary}
                      </p>
                      {topicRecord.keyFormulasLatex.length > 0 ? (
                        <div className="space-y-2 rounded-xl border border-arena-border bg-arena-canvas/80 p-3">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                            Hệ thống công thức nền tảng của chương
                          </div>
                          {topicRecord.keyFormulasLatex.map((f, idx) => (
                            <AcademicMarkdown
                              key={idx}
                              content={`$$${f}$$`}
                              showWarningBadge={false}
                            />
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </motion.aside>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

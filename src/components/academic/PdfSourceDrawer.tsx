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
import {
  openPdfDocument,
  renderOpenedPdfPageToCanvas,
  type OpenedPdfDocument,
  type PdfPageRenderTask,
} from '@/lib/ai/pdfRenderer';
import { downloadPdfBlobFromSupabase } from '@/lib/cloud/syncEngine';
import { AcademicMarkdown } from '@/components/academic/AcademicMarkdown';
import { useEscapeKey } from '@/hooks/useEscapeKey';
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
  const [openedPdfDoc, setOpenedPdfDoc] = useState<OpenedPdfDocument | null>(
    null
  );
  const [pageNumber, setPageNumber] = useState(Math.max(1, initialPage));
  const [totalPages, setTotalPages] = useState(1);
  const [scale, setScale] = useState(1.25);
  const [loading, setLoading] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeRenderTaskRef = useRef<PdfPageRenderTask | null>(null);

  useEscapeKey(isOpen, onClose);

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
        const isPdfDoc = !doc || doc.fileType === 'pdf';
        let resolvedBuffer = isPdfDoc ? (blob?.data ?? null) : null;
        if (isPdfDoc && !resolvedBuffer && doc?.storagePath) {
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

  // Mở PDFDocumentProxy 1 lần cho mỗi file PDF và luôn giải phóng qua doc.destroy()
  useEffect(() => {
    if (!isOpen || !pdfData || (docRecord && docRecord.fileType !== 'pdf')) {
      setOpenedPdfDoc(null);
      return;
    }

    let cancelled = false;
    let docInstance: OpenedPdfDocument | null = null;

    const loadDoc = async () => {
      try {
        const doc = await openPdfDocument(pdfData);
        if (cancelled) {
          void doc.destroy();
          return;
        }
        docInstance = doc;
        setOpenedPdfDoc(doc);
        setTotalPages(doc.numPages);
      } catch (err) {
        if (!cancelled) {
          setRenderError(
            err instanceof Error ? err.message : 'Không thể giải mã tệp PDF.'
          );
        }
      }
    };

    void loadDoc();

    return () => {
      cancelled = true;
      setOpenedPdfDoc(null);
      if (docInstance) {
        void docInstance.destroy();
      }
    };
  }, [isOpen, pdfData]);

  // Chỉ render lại trang canvas khi đổi trang hoặc zoom trên cùng PDFDocumentProxy
  useEffect(() => {
    if (!isOpen || !openedPdfDoc || !canvasRef.current) return;
    let cancelled = false;
    setRenderError(null);

    if (activeRenderTaskRef.current) {
      activeRenderTaskRef.current.cancel();
      activeRenderTaskRef.current = null;
    }

    const draw = async () => {
      if (!canvasRef.current) return;
      try {
        const info = await renderOpenedPdfPageToCanvas(
          openedPdfDoc,
          pageNumber,
          canvasRef.current,
          scale,
          (task) => {
            activeRenderTaskRef.current = task;
          }
        );
        if (!cancelled) {
          setTotalPages(info.totalPages);
        }
      } catch (err) {
        const errName = err instanceof Error ? err.name : '';
        if (errName === 'RenderingCancelledException') {
          return;
        }
        if (!cancelled) {
          setRenderError(
            err instanceof Error
              ? err.message
              : 'Không thể render trang PDF này.'
          );
        }
      } finally {
        activeRenderTaskRef.current = null;
      }
    };

    void draw();
    return () => {
      cancelled = true;
      if (activeRenderTaskRef.current) {
        activeRenderTaskRef.current.cancel();
        activeRenderTaskRef.current = null;
      }
    };
  }, [isOpen, openedPdfDoc, pageNumber, scale]);

  return (
    <AnimatePresence>
      {isOpen ? (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#18181B]/60 backdrop-blur-sm no-print"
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
            className="flex h-full w-full flex-col border-l-2 border-[#18181B] bg-white shadow-2xl sm:max-w-xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b-2 border-[#18181B] bg-[#FFFDF7] px-4 py-3.5">
              <div className="min-w-0 flex-1 pr-2">
                <div className="flex items-center gap-2 text-xs font-black text-[#2563EB]">
                  <FileText className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {docRecord?.fileName ?? 'Tài liệu tham chiếu'}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] font-semibold text-[#52525B]">
                  Trang {pageNumber}
                  {sectionTitle ? ` · ${sectionTitle}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng xem nguồn PDF"
                className="rounded-xl border-2 border-[#18181B] bg-white p-1.5 text-[#18181B] hover:bg-[#F4F4F5]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Controls if real PDF binary exists */}
            {pdfData ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#18181B] bg-white px-4 py-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pageNumber <= 1}
                    onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                    aria-label="Trang trước"
                    className="rounded-lg border-2 border-[#18181B] bg-[#FFFDF7] p-1.5 text-[#18181B] disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="font-mono text-xs font-black text-[#18181B]">
                    Trang {pageNumber} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={pageNumber >= totalPages}
                    onClick={() =>
                      setPageNumber((p) => Math.min(totalPages, p + 1))
                    }
                    aria-label="Trang sau"
                    className="rounded-lg border-2 border-[#18181B] bg-[#FFFDF7] p-1.5 text-[#18181B] disabled:opacity-40"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setScale((s) => Math.max(0.75, s - 0.2))}
                    aria-label="Thu nhỏ"
                    className="rounded-lg border-2 border-[#18181B] bg-[#FFFDF7] p-1.5 text-[#18181B]"
                  >
                    <ZoomOut className="h-4 w-4" />
                  </button>
                  <span className="font-mono text-[11px] font-bold text-[#18181B]">
                    {Math.round(scale * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setScale((s) => Math.min(2.2, s + 0.2))}
                    aria-label="Phóng to"
                    className="rounded-lg border-2 border-[#18181B] bg-[#FFFDF7] p-1.5 text-[#18181B]"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : null}

            {/* Body */}
            <div className="flex-1 overflow-auto bg-[#FFFDF7] p-4">
              {loading ? (
                <div className="flex h-48 items-center justify-center gap-2 text-xs font-bold text-[#52525B]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
                  Đang tải trang nguồn...
                </div>
              ) : pdfData ? (
                <div className="flex flex-col items-center">
                  {renderError ? (
                    <div className="rounded-xl border-2 border-[#18181B] bg-[#FFE4E6] p-3 text-xs font-bold text-[#9F1239]">
                      {renderError}
                    </div>
                  ) : (
                    <canvas
                      ref={canvasRef}
                      className="max-w-full rounded-xl border-2 border-[#18181B] bg-white shadow-tactile"
                    />
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-2xl border-2 border-[#18181B] bg-[#EFF6FF] p-4 text-xs leading-relaxed text-[#18181B]">
                    <div className="mb-1.5 flex items-center gap-2 font-black text-[#1D4ED8]">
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
                    <p className="mt-2 font-medium text-[#3F3F46]">
                      {docRecord?.fileType === 'demo'
                        ? 'Với các file PDF do bạn tự tải lên ở Thư viện, khung này sẽ render trực tiếp ảnh trang PDF gốc bằng PDF.js và nhảy thẳng tới đúng trang.'
                        : 'Tài liệu dạng văn bản/ảnh lưu tóm tắt chương mục dưới đây.'}
                    </p>
                  </div>

                  {topicRecord ? (
                    <div className="space-y-3 rounded-2xl border-2 border-[#18181B] bg-white p-4 shadow-tactile-sm">
                      <h3 className="text-sm font-black text-[#18181B]">
                        {topicRecord.title}
                      </h3>
                      <p className="text-xs font-medium text-[#52525B]">
                        {topicRecord.summary}
                      </p>
                      {topicRecord.keyFormulasLatex.length > 0 ? (
                        <div className="space-y-2 rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] p-3">
                          <div className="text-[11px] font-black uppercase tracking-wider text-[#059669]">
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

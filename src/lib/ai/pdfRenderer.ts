'use client';

import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';

export interface PdfOutlineAndInfo {
  totalPages: number;
  outlineTitles: string[];
}

export interface RenderedPdfPageVision {
  pageNumber: number;
  pngBase64: string;
  extractedText: string;
}

export type OpenedPdfDocument = PDFDocumentProxy;
export type PdfPageRenderTask = RenderTask;

async function getPdfJs() {
  if (typeof window === 'undefined') {
    throw new Error('pdfjs-dist chỉ được phép chạy trên trình duyệt.');
  }
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  return pdfjs;
}

export async function openPdfDocument(
  bytes: ArrayBuffer
): Promise<OpenedPdfDocument> {
  const pdfjs = await getPdfJs();
  const copy = bytes.slice(0);
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(copy) });
  return loadingTask.promise;
}

export async function getPdfInfoAndOutline(
  bytes: ArrayBuffer
): Promise<PdfOutlineAndInfo> {
  const doc = await openPdfDocument(bytes);

  try {
    const outlineTitles: string[] = [];
    try {
      const outline = await doc.getOutline();
      if (Array.isArray(outline)) {
        const walk = (items: typeof outline, depth = 0) => {
          for (const item of items) {
            if (item.title && depth <= 1) {
              outlineTitles.push(item.title.trim());
            }
            if (
              Array.isArray(item.items) &&
              item.items.length > 0 &&
              depth < 1
            ) {
              walk(item.items, depth + 1);
            }
          }
        };
        walk(outline);
      }
    } catch {
      // Một số PDF scan không có mục lục bookmark
    }

    return {
      totalPages: doc.numPages,
      outlineTitles: outlineTitles.slice(0, 40),
    };
  } finally {
    await doc.destroy();
  }
}

export async function renderPdfChunkToVisionImages(
  bytes: ArrayBuffer,
  startPage: number,
  endPage: number,
  opts?: { scale?: number; maxPagesToRender?: number }
): Promise<RenderedPdfPageVision[]> {
  const doc = await openPdfDocument(bytes);

  try {
    const scale = opts?.scale ?? 1.85;
    const clampedStart = Math.max(1, startPage);
    const clampedEnd = Math.min(doc.numPages, endPage);
    const results: RenderedPdfPageVision[] = [];

    for (let p = clampedStart; p <= clampedEnd; p += 1) {
      const page = await doc.getPage(p);
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      await page.render({ canvasContext: ctx, viewport }).promise;
      const dataUrl = canvas.toDataURL('image/png');
      const pngBase64 = dataUrl.replace(/^data:image\/png;base64,/, '');

      let extractedText = '';
      try {
        const textContent = await page.getTextContent();
        extractedText = textContent.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
      } catch {
        extractedText = '';
      }

      canvas.width = 0;
      canvas.height = 0;

      results.push({
        pageNumber: p,
        pngBase64,
        extractedText,
      });
    }

    return results;
  } finally {
    await doc.destroy();
  }
}

export async function renderOpenedPdfPageToCanvas(
  doc: OpenedPdfDocument,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale = 1.35,
  onTaskCreated?: (task: PdfPageRenderTask) => void
): Promise<{ totalPages: number }> {
  const safePage = Math.max(1, Math.min(doc.numPages, pageNumber));
  const page = await doc.getPage(safePage);

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const viewport = page.getViewport({ scale });

  canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
  canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
  canvas.style.width = `${Math.floor(viewport.width)}px`;
  canvas.style.height = `${Math.floor(viewport.height)}px`;

  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const task = page.render({ canvasContext: ctx, viewport });
    onTaskCreated?.(task);
    await task.promise;
  }

  return { totalPages: doc.numPages };
}

export async function renderPdfPageToCanvas(
  bytes: ArrayBuffer,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale = 1.35
): Promise<{ totalPages: number }> {
  const doc = await openPdfDocument(bytes);
  try {
    return await renderOpenedPdfPageToCanvas(doc, pageNumber, canvas, scale);
  } finally {
    await doc.destroy();
  }
}

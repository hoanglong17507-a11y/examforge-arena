import type { PDFDocument } from 'pdf-lib';

export interface PdfChunkItem {
  chunkIndex: number;
  startPage: number; // 1-based inclusive
  endPage: number; // 1-based inclusive
  byteLength: number;
  base64: string;
}

export interface ChunkedPdfResult {
  totalPages: number;
  chunks: PdfChunkItem[];
}

/**
 * Chuyển đổi Uint8Array sang Base64 theo từng lát cắt 32KB để tránh lỗi
 * Maximum call stack size exceeded trên các tệp PDF/ảnh lớn.
 */
export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const CHUNK_SIZE = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, i + CHUNK_SIZE);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

export async function fileToBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  return uint8ArrayToBase64(new Uint8Array(buffer));
}

async function buildSubPdfBase64(
  sourceDoc: PDFDocument,
  zeroBasedIndices: number[]
): Promise<{ bytes: Uint8Array; base64: string }> {
  const { PDFDocument } = await import('pdf-lib');
  const subDoc = await PDFDocument.create();
  const copiedPages = await subDoc.copyPages(sourceDoc, zeroBasedIndices);
  for (const page of copiedPages) {
    subDoc.addPage(page);
  }
  const bytes = await subDoc.save();
  return {
    bytes,
    base64: uint8ArrayToBase64(bytes),
  };
}

/**
 * Tách 1 khoảng trang cụ thể [startPage..endPage] (1-based) thành sub-PDF Base64.
 */
export async function slicePdfRange(
  buffer: ArrayBuffer,
  startPage: number,
  endPage: number
): Promise<PdfChunkItem> {
  const { PDFDocument } = await import('pdf-lib');
  const sourceDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const totalPages = sourceDoc.getPageCount();
  const safeStart = Math.max(1, Math.min(totalPages, startPage));
  const safeEnd = Math.max(safeStart, Math.min(totalPages, endPage));

  const indices: number[] = [];
  for (let p = safeStart - 1; p <= safeEnd - 1; p += 1) {
    indices.push(p);
  }

  const { bytes, base64 } = await buildSubPdfBase64(sourceDoc, indices);
  return {
    chunkIndex: 0,
    startPage: safeStart,
    endPage: safeEnd,
    byteLength: bytes.length,
    base64,
  };
}

/**
 * Smart Visual PDF Slicer:
 * - Mặc định tách theo cụm 10 trang (trong dải 8–12 trang) có gối đầu 1 trang
 *   (1-page overlap, VD: 1-10, 10-19, 19-28...) để bài toán/chứng minh qua trang không bị cắt đứt.
 * - Nếu 1 cụm vượt ngưỡng maxChunkBytes (mặc định 12MB), tự động chia đôi số trang xuống tới 1 trang.
 */
export async function inspectAndChunkPdf(
  fileOrBuffer: File | ArrayBuffer,
  opts?: {
    pagesPerChunk?: number;
    overlapPages?: number;
    maxChunkBytes?: number;
    fileName?: string;
  }
): Promise<ChunkedPdfResult> {
  const pagesPerChunk = Math.max(2, Math.min(12, opts?.pagesPerChunk ?? 10));
  const overlapPages = Math.max(0, Math.min(2, opts?.overlapPages ?? 1));
  const maxChunkBytes = opts?.maxChunkBytes ?? 12 * 1024 * 1024;

  const buffer =
    fileOrBuffer instanceof ArrayBuffer
      ? fileOrBuffer
      : await fileOrBuffer.arrayBuffer();
  const labelName =
    opts?.fileName ??
    (fileOrBuffer instanceof File ? fileOrBuffer.name : 'document.pdf');

  const { PDFDocument } = await import('pdf-lib');
  const sourceDoc = await PDFDocument.load(buffer, {
    ignoreEncryption: true,
  });
  const totalPages = sourceDoc.getPageCount();

  if (totalPages === 0) {
    throw new Error(`Tệp PDF "${labelName}" không có trang nào.`);
  }

  const step = Math.max(1, pagesPerChunk - overlapPages);
  const rawRanges: Array<{ start: number; end: number }> = [];

  for (let start = 0; start < totalPages; start += step) {
    const end = Math.min(totalPages - 1, start + pagesPerChunk - 1);
    rawRanges.push({ start, end });
    if (end >= totalPages - 1) break;
  }

  const finalChunks: PdfChunkItem[] = [];

  async function processRange(start: number, end: number): Promise<void> {
    const indices: number[] = [];
    for (let i = start; i <= end; i += 1) {
      indices.push(i);
    }

    const { bytes, base64 } = await buildSubPdfBase64(sourceDoc, indices);

    if (bytes.length > maxChunkBytes && indices.length > 1) {
      const mid = Math.floor((start + end) / 2);
      await processRange(start, mid);
      await processRange(mid + 1, end);
      return;
    }

    finalChunks.push({
      chunkIndex: finalChunks.length,
      startPage: start + 1,
      endPage: end + 1,
      byteLength: bytes.length,
      base64,
    });
  }

  for (const range of rawRanges) {
    await processRange(range.start, range.end);
  }

  return {
    totalPages,
    chunks: finalChunks,
  };
}

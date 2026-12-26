import { db } from '@/lib/db/dexie';
import {
  deleteDocumentFromSupabase,
  downloadStudyFileFromSupabase,
  inferDocumentMimeType,
  MAX_CLOUD_FILE_BYTES,
  scheduleBackgroundCloudSync,
  uploadStudyDocumentToSupabase,
} from '@/lib/cloud/syncEngine';
import {
  buildGenerationOrderPrompt,
  type GenerationDifficultyPreset,
} from '@/lib/ai/generationOrder';
import {
  AiQuotaError,
  callProviderStructuredJson,
  type QuotaStatusCode,
  type UnifiedContentPart,
} from '@/lib/ai/providerAdapter';
import {
  fileToBase64,
  inspectAndChunkPdf,
  slicePdfRange,
  uint8ArrayToBase64,
} from '@/lib/ai/pdfChunker';
import {
  getPdfInfoAndOutline,
  renderPdfChunkToVisionImages,
} from '@/lib/ai/pdfRenderer';
import {
  aiTopicExtractionOutputSchema,
  normalizePriorityTag,
  questionBatchResponseSchema,
  topicExtractionResponseSchema,
  validateAndSanitizeAiQuestions,
} from '@/lib/ai/schemas';
import { sanitizeLatexInJson } from '@/lib/math/latexSanitizer';
import {
  getActiveProviderProfile,
  hasAnyConfiguredProvider,
} from '@/lib/settings/aiProviders';
import { createId } from '@/lib/utils/id';
import type {
  AiProviderProfile,
  DocumentChunkRange,
  DocumentFileType,
  DocumentRecord,
  TopicRecord,
} from '@/types/arena';

export interface IngestionConfig {
  modelOverride?: string;
  courseId?: string;
  questionsPerChunk: number;
  includeFeynmanChecks: boolean;
  difficultyPreset?: GenerationDifficultyPreset;
  customOrder?: string;
}

export interface IngestionProgress {
  fileIndex: number;
  totalFiles: number;
  fileName: string;
  currentChunk: number;
  totalChunks: number;
  pageRangeLabel: string;
  topicsFound: number;
  questionsSaved: number;
  statusText: string;
  cloudStatus?: 'uploading' | 'synced' | 'too_large' | 'local' | 'error';
}

export interface PreparedChunkItem {
  label: string;
  startPage: number;
  endPage: number;
  kind: 'pdf_chunk' | 'image' | 'text';
  pdfBase64?: string;
  imageBase64?: string;
  imageMimeType?: string;
  textContent?: string;
}

export interface IngestionResumeState {
  remainingFiles: File[];
  currentFileIndex: number;
  documentId: string;
  fileType: DocumentFileType;
  pdfBuffer?: ArrayBuffer;
  outlineTitles?: string[];
  preparedChunks: PreparedChunkItem[];
  nextChunkIndex: number;
  topicRecords: TopicRecord[];
  createdDocumentIds: string[];
  totalTopicsCreated: number;
  totalQuestionsCreated: number;
  warnings: string[];
}

export interface IncompleteDocumentInfo {
  isIncomplete: boolean;
  completedCount: number;
  totalCount: number;
  nextChunkIndex: number;
  nextChunkLabel: string | null;
}

export function getIncompleteDocumentInfo(
  doc: Pick<
    DocumentRecord,
    'fileType' | 'status' | 'processedChunks' | 'totalChunks' | 'chunkRanges'
  >
): IncompleteDocumentInfo {
  if (doc.fileType === 'demo') {
    const total = Math.max(0, doc.totalChunks);
    return {
      isIncomplete: false,
      completedCount: total,
      totalCount: total,
      nextChunkIndex: total,
      nextChunkLabel: null,
    };
  }

  if (doc.chunkRanges && doc.chunkRanges.length > 0) {
    const totalCount = doc.chunkRanges.length;
    const completedCount = doc.chunkRanges.filter((r) => r.completed).length;
    const firstPendingIdx = doc.chunkRanges.findIndex((r) => !r.completed);
    if (firstPendingIdx !== -1) {
      const pendingRange = doc.chunkRanges[firstPendingIdx];
      const nextChunkLabel =
        doc.fileType === 'pdf'
          ? `Tr.${pendingRange.startPage}–${pendingRange.endPage}`
          : doc.fileType === 'image'
            ? 'Ảnh gốc'
            : `Phần ${firstPendingIdx + 1}/${totalCount}`;
      return {
        isIncomplete: true,
        completedCount,
        totalCount,
        nextChunkIndex: firstPendingIdx,
        nextChunkLabel,
      };
    }
    return {
      isIncomplete: false,
      completedCount,
      totalCount,
      nextChunkIndex: totalCount,
      nextChunkLabel: null,
    };
  }

  const totalCount = Math.max(1, doc.totalChunks || 1);
  const completedCount = Math.max(0, Math.min(totalCount, doc.processedChunks || 0));
  if (
    (doc.status === 'error' || doc.status === 'processing') &&
    completedCount < totalCount
  ) {
    return {
      isIncomplete: true,
      completedCount,
      totalCount,
      nextChunkIndex: completedCount,
      nextChunkLabel: `Phần ${completedCount + 1}/${totalCount}`,
    };
  }

  return {
    isIncomplete: false,
    completedCount,
    totalCount,
    nextChunkIndex: totalCount,
    nextChunkLabel: null,
  };
}

export interface IngestionBatchResult {
  status: 'completed' | 'missing_key' | 'quota_paused' | 'aborted' | 'error';
  createdDocumentIds: string[];
  totalTopicsCreated: number;
  totalQuestionsCreated: number;
  warnings: string[];
  resumeState?: IngestionResumeState;
  pausedAtLabel?: string;
  quotaError?: {
    statusCode: QuotaStatusCode;
    providerLabel: string;
    message: string;
    pausedAtLabel: string;
  };
  errorMessage?: string;
}

const TOPIC_JSON_HINT = `{
  "documentSummary": "string",
  "topics": [
    {
      "title": "string",
      "priorityTag": "core" | "high_yield" | "trap_heavy",
      "keyFormulasLatex": ["string"],
      "summary": "string"
    }
  ]
}`;

const QUESTION_BATCH_JSON_HINT = `{
  "questions": [
    {
      "topicTitle": "string",
      "type": "single_choice" | "multi_choice" | "short_answer" | "spot_the_error",
      "difficulty": 1 | 2 | 3,
      "isFeynmanCheck": boolean,
      "trapCategory": "string",
      "stemLatex": "string",
      "intuitionHintLatex": "string",
      "options": [{"id": "A"|"B"|"C"|"D", "contentLatex": "string", "trapDiagnosis": "string"}],
      "correctOptionIds": ["A"|"B"|"C"|"D"],
      "numericValue": number | null,
      "tolerance": number | null,
      "unit": string | null,
      "acceptedTexts": ["string"],
      "stepByStepSolutionLatex": "string",
      "socraticPrompts": ["string"],
      "sourcePage": number | null,
      "sourceSection": string | null,
      "conceptStage": "origin" | "formula" | "intuition" | "boundary" | "trap" | "application",
      "conceptTakeawayLatex": "string (1 dòng chốt bản chất ngắn gọn chuẩn SI)"
    }
  ]
}`;

export function detectDocumentFileType(file: File): DocumentFileType | null {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf') || file.type === 'application/pdf') return 'pdf';
  if (
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp') ||
    file.type.startsWith('image/')
  ) {
    return 'image';
  }
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'markdown';
  if (lower.endsWith('.txt') || file.type === 'text/plain') return 'text';
  return null;
}

function splitTextIntoChunks(text: string, maxChars = 14000): string[] {
  const normalized = text.trim();
  if (!normalized) return ['(Tài liệu trống)'];
  if (normalized.length <= maxChars) return [normalized];

  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < normalized.length) {
    let end = Math.min(normalized.length, cursor + maxChars);
    if (end < normalized.length) {
      const lastNewline = normalized.lastIndexOf('\n', end);
      if (lastNewline > cursor + maxChars * 0.6) {
        end = lastNewline;
      }
    }
    chunks.push(normalized.slice(cursor, end));
    cursor = end;
  }
  return chunks;
}

const TOPIC_SYSTEM_INSTRUCTION = `Bạn là Giáo sư Đại học & Chuyên gia Thiết kế Đề thi Cuối kì.
Hãy đọc toàn bộ nội dung tài liệu (kể cả đồ thị, sơ đồ mạch điện, hình vẽ hình học, bảng số liệu và công thức trong PDF/ảnh).
Nhiệm vụ:
1. Tóm tắt ngắn gọn tài liệu.
2. Phân tách thành các Chương/Chủ đề học thuật rõ ràng, gắn thẻ mức độ trọng tâm:
   - "core": Cốt lõi nền tảng
   - "high_yield": Hay ra thi cuối kì
   - "trap_heavy": Nhiều bẫy dấu, điều kiện biên, đơn vị SI
3. Liệt kê các công thức LaTeX chuẩn hệ đơn vị SI (m, kg, s, N, J, rad, C, T, V, W).
Trả về JSON đúng schema yêu cầu.`;

function buildQuestionSystemInstruction(
  questionsPerChunk: number,
  includeFeynmanChecks: boolean,
  difficultyPreset: GenerationDifficultyPreset = 'balanced',
  customOrder?: string
): string {
  const orderDirective = buildGenerationOrderPrompt(
    difficultyPreset,
    customOrder
  );

  return `Bạn là Chuyên gia Ra Đề Thi Đại Học & Chẩn Đoán Lỗi Tư Duy.
Hãy phân tích kỹ nội dung học thuật (bao gồm cả hình vẽ, đồ thị, mạch điện, bảng biểu nếu có) và sinh ${questionsPerChunk} câu hỏi chất lượng cao.

${orderDirective}

Đa dạng hóa 4 định dạng:
- "single_choice": 4 phương án A,B,C,D, đúng 1 đáp án.
- "multi_choice": 4 phương án A,B,C,D, có >= 2 đáp án đúng.
- "short_answer": điền kết quả số/biểu thức ngắn (options = [], correctOptionIds = [], điền numericValue, tolerance, unit, acceptedTexts).
- "spot_the_error": 4 phương án A,B,C,D tương ứng Bước 1..4 của lời giải KaTeX; chỉ định 1 bước BẮT ĐẦU sai logic/dấu/điều kiện biên.

${includeFeynmanChecks ? 'Hãy có ít nhất 1 câu isFeynmanCheck = true (câu hỏi định tính kiểm tra trực giác "Nếu X tăng gấp đôi...").' : 'Đặt isFeynmanCheck = false.'}

QUAN TRỌNG:
- Giữ nguyên ký hiệu, chiều quy ước và công thức đúng như giáo trình gốc.
- Ghi rõ sourcePage (số trang nguồn 1-based) và sourceSection (tên mục/định lý) cho mỗi câu hỏi.
- BẮT BUỘC gắn conceptStage (origin | formula | intuition | boundary | trap | application) và conceptTakeawayLatex (đúng 1 dòng chốt bản chất ngắn gọn 12–25 từ chuẩn SI, dùng $...$ nếu có công thức) cho mọi câu hỏi.
- Mọi công thức phải chuẩn SI, bọc $...$ hoặc $$...$$ và escape kép LaTeX trong JSON (\\\\frac, \\\\theta, \\\\beta).
- Mỗi phương án trong options PHẢI có trapDiagnosis giải thích cụ thể vì sao chọn phương án đó là đúng hoặc mắc bẫy gì.`;
}

async function buildUnifiedPartsForChunk(
  chunk: PreparedChunkItem,
  profile: AiProviderProfile,
  pdfBuffer?: ArrayBuffer
): Promise<UnifiedContentPart[]> {
  if (chunk.kind === 'text') {
    return [{ type: 'text', text: chunk.textContent ?? '' }];
  }

  if (chunk.kind === 'image' && chunk.imageBase64) {
    return [
      {
        type: 'image_base64',
        base64: chunk.imageBase64,
        mimeType: chunk.imageMimeType ?? 'image/png',
      },
    ];
  }

  // PDF Chunk
  if (profile.kind === 'gemini_native' && chunk.pdfBase64) {
    return [
      {
        type: 'pdf_base64',
        base64: chunk.pdfBase64,
        mimeType: 'application/pdf',
      },
    ];
  }

  // OpenAI-Compatible: render từng trang trong cụm thành ảnh PNG 150-180 DPI kèm text đối chiếu
  if (pdfBuffer) {
    const renderedPages = await renderPdfChunkToVisionImages(
      pdfBuffer,
      chunk.startPage,
      chunk.endPage,
      { scale: 1.85 }
    );
    const parts: UnifiedContentPart[] = [];
    const textDigest = renderedPages
      .map(
        (p) =>
          `--- [Trang ${p.pageNumber}] ---\n${p.extractedText || '(Trang hình ảnh/scan)'}`
      )
      .join('\n\n');

    parts.push({
      type: 'text',
      text: `Nội dung trích đối chiếu của ${chunk.label}:\n${textDigest}`,
    });

    if (profile.supportsVision !== false) {
      for (const p of renderedPages) {
        parts.push({
          type: 'image_base64',
          base64: p.pngBase64,
          mimeType: 'image/png',
        });
      }
    }
    return parts;
  }

  return [
    {
      type: 'text',
      text: `Phạm vi: ${chunk.label}`,
    },
  ];
}

export async function runIngestionPipeline(params: {
  files: File[];
  config: IngestionConfig;
  resumeState?: IngestionResumeState;
  signal?: AbortSignal;
  onProgress?: (progress: IngestionProgress) => void;
}): Promise<IngestionBatchResult> {
  const { files, config, resumeState, signal, onProgress } = params;

  if (!hasAnyConfiguredProvider()) {
    return {
      status: 'missing_key',
      createdDocumentIds: resumeState?.createdDocumentIds ?? [],
      totalTopicsCreated: resumeState?.totalTopicsCreated ?? 0,
      totalQuestionsCreated: resumeState?.totalQuestionsCreated ?? 0,
      warnings: resumeState?.warnings ?? [],
    };
  }

  const profile = getActiveProviderProfile();
  const activeFiles = resumeState ? resumeState.remainingFiles : files;
  const startFileIdx = resumeState ? resumeState.currentFileIndex : 0;

  const createdDocumentIds = [...(resumeState?.createdDocumentIds ?? [])];
  const warnings = [...(resumeState?.warnings ?? [])];
  let totalTopicsCreated = resumeState?.totalTopicsCreated ?? 0;
  let totalQuestionsCreated = resumeState?.totalQuestionsCreated ?? 0;

  let currentFileIdx = startFileIdx;
  let currentDocId = resumeState?.documentId ?? '';
  let currentFileType: DocumentFileType = resumeState?.fileType ?? 'pdf';
  let currentPdfBuffer = resumeState?.pdfBuffer;
  let currentOutlineTitles: string[] = resumeState?.outlineTitles ?? [];
  let currentChunks: PreparedChunkItem[] = resumeState?.preparedChunks ?? [];
  let currentChunkIdx = resumeState?.nextChunkIndex ?? 0;
  let currentTopicRecords: TopicRecord[] = resumeState?.topicRecords ?? [];
  let currentFileLabel = '';

  const buildResumeSnapshot = (): IngestionResumeState | undefined => {
    if (currentFileIdx >= activeFiles.length) return undefined;
    const hasPreparedDoc =
      Boolean(currentDocId) && currentChunks.length > 0;
    if (
      hasPreparedDoc &&
      currentChunkIdx >= currentChunks.length &&
      currentFileIdx + 1 >= activeFiles.length
    ) {
      return undefined;
    }
    if (!hasPreparedDoc) {
      return {
        remainingFiles: activeFiles,
        currentFileIndex: currentFileIdx,
        documentId: '',
        fileType: currentFileType,
        preparedChunks: [],
        nextChunkIndex: 0,
        topicRecords: [],
        createdDocumentIds,
        totalTopicsCreated,
        totalQuestionsCreated,
        warnings,
      };
    }
    return {
      remainingFiles: activeFiles,
      currentFileIndex: currentFileIdx,
      documentId: currentDocId,
      fileType: currentFileType,
      pdfBuffer: currentPdfBuffer,
      outlineTitles: currentOutlineTitles,
      preparedChunks: currentChunks,
      nextChunkIndex: currentChunkIdx,
      topicRecords: currentTopicRecords,
      createdDocumentIds,
      totalTopicsCreated,
      totalQuestionsCreated,
      warnings,
    };
  };

  try {
    for (let fileIdx = startFileIdx; fileIdx < activeFiles.length; fileIdx += 1) {
      currentFileIdx = fileIdx;
      const file = activeFiles[fileIdx];
      currentFileLabel = file.name;
      const detectedType = detectDocumentFileType(file);
      if (!detectedType) {
        warnings.push(`Bỏ qua "${file.name}": định dạng không được hỗ trợ.`);
        continue;
      }

      const isResumingThisFile =
        Boolean(resumeState) &&
        fileIdx === startFileIdx &&
        Boolean(resumeState?.documentId) &&
        (resumeState?.preparedChunks.length ?? 0) > 0;

      if (!isResumingThisFile) {
        currentFileType = detectedType;
        currentChunks = [];
        currentChunkIdx = 0;
        currentTopicRecords = [];
        currentPdfBuffer = undefined;
        currentOutlineTitles = [];

        onProgress?.({
          fileIndex: fileIdx,
          totalFiles: activeFiles.length,
          fileName: file.name,
          currentChunk: 0,
          totalChunks: 1,
          pageRangeLabel: 'Đang cắt cụm trang thông minh...',
          topicsFound: totalTopicsCreated,
          questionsSaved: totalQuestionsCreated,
          statusText: `Đang phân tích cấu trúc "${file.name}"...`,
        });

        let pageCount = 1;
        let originalBlobBuffer: ArrayBuffer | null = null;
        const resolvedMimeType = inferDocumentMimeType(
          file.name,
          detectedType,
          file.type || undefined
        );

        if (file.size > MAX_CLOUD_FILE_BYTES) {
          warnings.push(
            `"${file.name}" (${(file.size / (1024 * 1024)).toFixed(1)} MB) vượt 45 MB (giới hạn Supabase Free): vẫn nạp cục bộ đầy đủ nhưng chưa thể đẩy file gốc lên Cloud.`
          );
        }

        if (detectedType === 'pdf') {
          const buffer = await file.arrayBuffer();
          currentPdfBuffer = buffer;
          originalBlobBuffer = buffer;

          try {
            const info = await getPdfInfoAndOutline(buffer);
            currentOutlineTitles = info.outlineTitles;
          } catch {
            currentOutlineTitles = [];
          }

          const chunked = await inspectAndChunkPdf(buffer, {
            pagesPerChunk: 10,
            overlapPages: 1,
            fileName: file.name,
          });
          pageCount = chunked.totalPages;

          for (const ch of chunked.chunks) {
            currentChunks.push({
              label: `Trang ${ch.startPage}–${ch.endPage} / ${chunked.totalPages}`,
              startPage: ch.startPage,
              endPage: ch.endPage,
              kind: 'pdf_chunk',
              pdfBase64: ch.base64,
            });
          }
        } else if (detectedType === 'image') {
          const [buffer, base64] = await Promise.all([
            file.arrayBuffer(),
            fileToBase64(file),
          ]);
          originalBlobBuffer = buffer;
          currentChunks.push({
            label: 'Ảnh bài tập / ghi chú',
            startPage: 1,
            endPage: 1,
            kind: 'image',
            imageBase64: base64,
            imageMimeType: resolvedMimeType,
          });
        } else {
          const text = await file.text();
          originalBlobBuffer = new TextEncoder().encode(text).buffer;
          const slices = splitTextIntoChunks(text);
          pageCount = slices.length;
          slices.forEach((slice, idx) => {
            currentChunks.push({
              label: `Phần ${idx + 1} / ${slices.length}`,
              startPage: idx + 1,
              endPage: idx + 1,
              kind: 'text',
              textContent: slice,
            });
          });
        }

        currentDocId = createId('doc');
        const chunkRanges: DocumentChunkRange[] = currentChunks.map((c) => ({
          startPage: c.startPage,
          endPage: c.endPage,
          completed: false,
        }));

        const docRecord: DocumentRecord = {
          id: currentDocId,
          title: file.name.replace(/\.[^.]+$/, ''),
          fileName: file.name,
          fileType: detectedType,
          mimeType: resolvedMimeType,
          fileSizeBytes: file.size,
          pageCount,
          status: 'processing',
          processedChunks: 0,
          totalChunks: currentChunks.length,
          summary: 'Đang bóc tách tri thức đa phương thức...',
          courseId: config.courseId || undefined,
          cloudFileStatus:
            file.size > MAX_CLOUD_FILE_BYTES ? 'too_large' : 'local',
          chunkRanges,
          updatedAt: Date.now(),
          createdAt: Date.now(),
        };

        await db.documents.put(docRecord);
        if (originalBlobBuffer) {
          await db.pdfBlobs.put({
            id: currentDocId,
            documentId: currentDocId,
            fileName: file.name,
            mimeType: resolvedMimeType,
            data: originalBlobBuffer,
            updatedAt: Date.now(),
          });
        }
        createdDocumentIds.push(currentDocId);
      }

      // Bóc tách Bản đồ Chương Mục (chạy cả khi Resume nếu lượt trước bị quota ngay bước lập chương)
      if (!isResumingThisFile || currentTopicRecords.length === 0) {
        const docTitle = file.name.replace(/\.[^.]+$/, '');
        const existingDoc = await db.documents.get(currentDocId);
        onProgress?.({
          fileIndex: fileIdx,
          totalFiles: activeFiles.length,
          fileName: file.name,
          currentChunk: 0,
          totalChunks: currentChunks.length,
          pageRangeLabel: 'Bóc tách Bản đồ Chương Mục',
          topicsFound: totalTopicsCreated,
          questionsSaved: totalQuestionsCreated,
          statusText: `${profile.label} đang lập Bản đồ Chương Mục...`,
        });

        const overviewParts: UnifiedContentPart[] = [];
        for (const firstChunk of currentChunks.slice(0, 2)) {
          const chunkParts = await buildUnifiedPartsForChunk(
            firstChunk,
            profile,
            currentPdfBuffer
          );
          overviewParts.push(...chunkParts);
        }
        const outlineHint =
          currentOutlineTitles.length > 0
            ? `\nMục lục phát hiện trong PDF:\n${currentOutlineTitles.map((t) => `- ${t}`).join('\n')}`
            : '';
        overviewParts.push({
          type: 'text',
          text: `Hãy lập danh sách các chương/chủ đề cốt lõi của tài liệu "${file.name}" theo schema JSON.${outlineHint}`,
        });

        const rawTopicOutput = await callProviderStructuredJson<unknown>({
          profile,
          modelOverride: config.modelOverride,
          parts: overviewParts,
          systemInstruction: TOPIC_SYSTEM_INSTRUCTION,
          geminiSchema: topicExtractionResponseSchema,
          jsonSchemaHint: TOPIC_JSON_HINT,
          signal,
        });

        const parsedTopics = aiTopicExtractionOutputSchema.safeParse(rawTopicOutput);
        if (parsedTopics.success) {
          await db.documents.update(currentDocId, {
            summary:
              parsedTopics.data.documentSummary ||
              existingDoc?.summary ||
              'Đã bóc tách tri thức đa phương thức.',
            updatedAt: Date.now(),
          });
          currentTopicRecords = parsedTopics.data.topics.map((t, idx) => ({
            id: createId('topic'),
            documentId: currentDocId,
            title: t.title,
            orderIndex: idx,
            priorityTag: normalizePriorityTag(t.priorityTag),
            keyFormulasLatex: t.keyFormulasLatex.map((f) =>
              sanitizeLatexInJson(f)
            ),
            summary: t.summary,
            masteryScore: 0,
            totalAttempts: 0,
            avgResponseMs: 0,
            updatedAt: Date.now(),
          }));
        }

        if (currentTopicRecords.length === 0) {
          currentTopicRecords = [
            {
              id: createId('topic'),
              documentId: currentDocId,
              title: `Chủ đề tổng hợp: ${docTitle}`,
              orderIndex: 0,
              priorityTag: 'core',
              keyFormulasLatex: [],
              summary: 'Chủ đề được tổng hợp tự động từ tài liệu đã nạp.',
              masteryScore: 0,
              totalAttempts: 0,
              avgResponseMs: 0,
              updatedAt: Date.now(),
            },
          ];
        }

        await db.topics.bulkPut(currentTopicRecords);
        totalTopicsCreated += currentTopicRecords.length;
      }

      // Xây dựng map tra cứu Topic
      const topicMapByTitle = new Map<string, string>();
      for (const t of currentTopicRecords) {
        topicMapByTitle.set(t.title.trim().toLowerCase(), t.id);
      }
      const fallbackTopicId = currentTopicRecords[0]?.id ?? '';
      const topicTitlesList = currentTopicRecords
        .map((t) => `- ${t.title}`)
        .join('\n');

      for (
        let cIdx = currentChunkIdx;
        cIdx < currentChunks.length;
        cIdx += 1
      ) {
        currentChunkIdx = cIdx;
        if (signal?.aborted) {
          if (currentDocId) {
            await db.documents.update(currentDocId, {
              status: 'error',
              updatedAt: Date.now(),
            });
          }
          if (totalTopicsCreated > 0 || totalQuestionsCreated > 0) {
            scheduleBackgroundCloudSync();
          }
          const resumeSnap = buildResumeSnapshot();
          return {
            status: 'aborted',
            createdDocumentIds,
            totalTopicsCreated,
            totalQuestionsCreated,
            warnings,
            resumeState: resumeSnap,
            pausedAtLabel: currentFileLabel || 'Điểm tạm dừng',
          };
        }

        const chunk = currentChunks[cIdx];
        currentFileLabel = `${file.name} (${chunk.label})`;

        onProgress?.({
          fileIndex: fileIdx,
          totalFiles: activeFiles.length,
          fileName: file.name,
          currentChunk: cIdx + 1,
          totalChunks: currentChunks.length,
          pageRangeLabel: chunk.label,
          topicsFound: totalTopicsCreated,
          questionsSaved: totalQuestionsCreated,
          statusText: `${profile.label} đang sinh câu hỏi (${chunk.label})...`,
        });

        const chunkParts = await buildUnifiedPartsForChunk(
          chunk,
          profile,
          currentPdfBuffer
        );
        const basePrompt = `Dựa trên nội dung đính kèm (${chunk.label}, thuộc khoảng trang ${chunk.startPage}–${chunk.endPage}), hãy gán topicTitle khớp nhất từ danh sách sau:\n${topicTitlesList}\n\nSinh đúng ${config.questionsPerChunk} câu hỏi chất lượng cao và điền sourcePage trong khoảng ${chunk.startPage}..${chunk.endPage}.`;

        let rawBatch = await callProviderStructuredJson<{
          questions?: unknown[];
        }>({
          profile,
          modelOverride: config.modelOverride,
          parts: [...chunkParts, { type: 'text', text: basePrompt }],
          systemInstruction: buildQuestionSystemInstruction(
            config.questionsPerChunk,
            config.includeFeynmanChecks,
            config.difficultyPreset ?? 'balanced',
            config.customOrder
          ),
          geminiSchema: questionBatchResponseSchema,
          jsonSchemaHint: QUESTION_BATCH_JSON_HINT,
          signal,
        });

        let validated = validateAndSanitizeAiQuestions(
          Array.isArray(rawBatch.questions) ? rawBatch.questions : [],
          {
            documentId: currentDocId,
            topicMapByTitle,
            fallbackTopicId,
            fallbackSourcePage: chunk.startPage,
          }
        );

        if (validated.validQuestions.length === 0 && validated.errors.length > 0) {
          const retryPrompt = `${basePrompt}\n\nLƯU Ý SỬA LỖI SCHEMA TỪ LẦN TRƯỚC:\n${validated.errors.join('\n')}`;
          rawBatch = await callProviderStructuredJson<{
            questions?: unknown[];
          }>({
            profile,
            modelOverride: config.modelOverride,
            parts: [...chunkParts, { type: 'text', text: retryPrompt }],
            systemInstruction: buildQuestionSystemInstruction(
              config.questionsPerChunk,
              config.includeFeynmanChecks,
              config.difficultyPreset ?? 'balanced',
              config.customOrder
            ),
            geminiSchema: questionBatchResponseSchema,
            jsonSchemaHint: QUESTION_BATCH_JSON_HINT,
            signal,
          });
          validated = validateAndSanitizeAiQuestions(
            Array.isArray(rawBatch.questions) ? rawBatch.questions : [],
            {
              documentId: currentDocId,
              topicMapByTitle,
              fallbackTopicId,
              fallbackSourcePage: chunk.startPage,
            }
          );
        }

        if (validated.validQuestions.length > 0) {
          await db.questions.bulkPut(validated.validQuestions);
          totalQuestionsCreated += validated.validQuestions.length;
        }
        if (validated.errors.length > 0) {
          warnings.push(
            `${file.name} (${chunk.label}): Đã lọc bỏ ${validated.errors.length} câu không đạt chuẩn Zod.`
          );
        }

        const existingDoc = await db.documents.get(currentDocId);
        const nextRanges = existingDoc?.chunkRanges?.map((r, rIdx) =>
          rIdx === cIdx ? { ...r, completed: true } : r
        );
        await db.documents.update(currentDocId, {
          processedChunks: cIdx + 1,
          chunkRanges: nextRanges,
          updatedAt: Date.now(),
        });
        currentChunkIdx = cIdx + 1;
      }

      await db.documents.update(currentDocId, {
        status: 'ready',
        processedChunks: currentChunks.length,
        updatedAt: Date.now(),
      });

      const finishedDoc = await db.documents.get(currentDocId);
      const localBlob = await db.pdfBlobs
        .where('documentId')
        .equals(currentDocId)
        .first();
      if (finishedDoc && localBlob) {
        onProgress?.({
          fileIndex: fileIdx,
          totalFiles: activeFiles.length,
          fileName: file.name,
          currentChunk: currentChunks.length,
          totalChunks: currentChunks.length,
          pageRangeLabel: 'Đồng bộ file gốc lên Cloud',
          topicsFound: totalTopicsCreated,
          questionsSaved: totalQuestionsCreated,
          statusText: 'Đang tải file lên Cloud...',
          cloudStatus: 'uploading',
        });

        const uploadRes = await uploadStudyDocumentToSupabase({
          doc: finishedDoc,
          blobData: localBlob.data,
          mimeType: localBlob.mimeType,
          topics: currentTopicRecords,
        });

        if (uploadRes.warning) {
          warnings.push(uploadRes.warning);
        }

        onProgress?.({
          fileIndex: fileIdx,
          totalFiles: activeFiles.length,
          fileName: file.name,
          currentChunk: currentChunks.length,
          totalChunks: currentChunks.length,
          pageRangeLabel:
            uploadRes.status === 'synced' ? 'Đã lưu Cloud' : 'Lưu cục bộ',
          topicsFound: totalTopicsCreated,
          questionsSaved: totalQuestionsCreated,
          statusText:
            uploadRes.status === 'synced'
              ? 'Đã lưu file gốc lên Cloud!'
              : 'Đã lưu tài liệu trên thiết bị.',
          cloudStatus: uploadRes.status,
        });
      }
    }

    scheduleBackgroundCloudSync();

    return {
      status: 'completed',
      createdDocumentIds,
      totalTopicsCreated,
      totalQuestionsCreated,
      warnings,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (currentDocId) {
        const doc = await db.documents.get(currentDocId);
        if (doc && getIncompleteDocumentInfo(doc).isIncomplete) {
          await db.documents.update(currentDocId, {
            status: 'error',
            updatedAt: Date.now(),
          });
        }
      }
      if (totalTopicsCreated > 0 || totalQuestionsCreated > 0) {
        scheduleBackgroundCloudSync();
      }
      return {
        status: 'aborted',
        createdDocumentIds,
        totalTopicsCreated,
        totalQuestionsCreated,
        warnings,
        resumeState: buildResumeSnapshot(),
        pausedAtLabel: currentFileLabel || 'Điểm tạm dừng',
      };
    }

    if (err instanceof AiQuotaError) {
      if (currentDocId) {
        await db.documents.update(currentDocId, {
          status: 'error',
          updatedAt: Date.now(),
        });
      }
      scheduleBackgroundCloudSync();

      const pausedLabel = currentFileLabel || 'Cụm hiện tại';
      const resumeStatePayload = buildResumeSnapshot();

      return {
        status: 'quota_paused',
        createdDocumentIds,
        totalTopicsCreated,
        totalQuestionsCreated,
        warnings,
        resumeState: resumeStatePayload,
        pausedAtLabel: pausedLabel,
        quotaError: {
          statusCode: err.statusCode,
          providerLabel: err.providerLabel,
          message: err.message,
          pausedAtLabel: pausedLabel,
        },
      };
    }

    for (const docId of createdDocumentIds) {
      const doc = await db.documents.get(docId);
      if (doc && doc.status === 'processing') {
        await db.documents.update(docId, {
          status: 'error',
          updatedAt: Date.now(),
        });
      }
    }
    if (totalTopicsCreated > 0 || totalQuestionsCreated > 0) {
      scheduleBackgroundCloudSync();
    }

    return {
      status: 'error',
      createdDocumentIds,
      totalTopicsCreated,
      totalQuestionsCreated,
      warnings,
      resumeState: buildResumeSnapshot(),
      pausedAtLabel: currentFileLabel || 'Cụm hiện tại',
      errorMessage:
        err instanceof Error
          ? err.message
          : 'Lỗi không xác định trong quá trình bóc tách tài liệu.',
    };
  }
}

export async function resumeDocumentFromDb(params: {
  documentId: string;
  config: IngestionConfig;
  signal?: AbortSignal;
  onProgress?: (progress: IngestionProgress) => void;
}): Promise<IngestionBatchResult> {
  const { documentId, config, signal, onProgress } = params;

  if (!hasAnyConfiguredProvider()) {
    return {
      status: 'missing_key',
      createdDocumentIds: [documentId],
      totalTopicsCreated: 0,
      totalQuestionsCreated: 0,
      warnings: [],
    };
  }

  const [doc, existingTopics, existingQuestionsCount] = await Promise.all([
    db.documents.get(documentId),
    db.topics.where('documentId').equals(documentId).sortBy('orderIndex'),
    db.questions.where('documentId').equals(documentId).count(),
  ]);

  if (!doc) {
    return {
      status: 'error',
      createdDocumentIds: [],
      totalTopicsCreated: 0,
      totalQuestionsCreated: 0,
      warnings: [],
      errorMessage: 'Không tìm thấy tài liệu này trong IndexedDB.',
    };
  }

  const info = getIncompleteDocumentInfo(doc);
  if (!info.isIncomplete) {
    return {
      status: 'completed',
      createdDocumentIds: [doc.id],
      totalTopicsCreated: existingTopics.length,
      totalQuestionsCreated: existingQuestionsCount,
      warnings: [],
    };
  }

  let localBlob: { data: ArrayBuffer; mimeType: string; fileName: string } | null =
    null;
  try {
    localBlob = await ensureLocalDocumentBlob(doc, (statusText) =>
      onProgress?.({
        fileIndex: 0,
        totalFiles: 1,
        fileName: doc.fileName,
        currentChunk: info.completedCount,
        totalChunks: info.totalCount,
        pageRangeLabel: 'Chuẩn bị file gốc',
        topicsFound: existingTopics.length,
        questionsSaved: existingQuestionsCount,
        statusText,
      })
    );
  } catch (err) {
    return {
      status: 'error',
      createdDocumentIds: [doc.id],
      totalTopicsCreated: existingTopics.length,
      totalQuestionsCreated: existingQuestionsCount,
      warnings: [],
      errorMessage:
        err instanceof Error
          ? err.message
          : 'Không thể tải lại tệp gốc để tiếp tục bóc tách.',
    };
  }

  if (!localBlob) {
    return {
      status: 'error',
      createdDocumentIds: [doc.id],
      totalTopicsCreated: existingTopics.length,
      totalQuestionsCreated: existingQuestionsCount,
      warnings: [],
      errorMessage:
        'Không tìm thấy tệp gốc trên thiết bị hoặc trên Cloud để tiếp tục bóc tách.',
    };
  }

  onProgress?.({
    fileIndex: 0,
    totalFiles: 1,
    fileName: doc.fileName,
    currentChunk: info.completedCount,
    totalChunks: info.totalCount,
    pageRangeLabel: info.nextChunkLabel ?? 'Đang khôi phục cụm trang...',
    topicsFound: existingTopics.length,
    questionsSaved: existingQuestionsCount,
    statusText: `Đang khôi phục tiến độ "${doc.fileName}" từ ${info.nextChunkLabel ?? 'điểm tạm dừng'}...`,
  });

  const preparedChunks: PreparedChunkItem[] = [];
  let outlineTitles: string[] = [];
  let pdfBuffer: ArrayBuffer | undefined;
  let nextChunkIndex = info.nextChunkIndex;

  try {
    if (doc.fileType === 'pdf') {
      pdfBuffer = localBlob.data;
      if (existingTopics.length === 0) {
        try {
          const pdfInfo = await getPdfInfoAndOutline(localBlob.data);
          outlineTitles = pdfInfo.outlineTitles;
        } catch {
          outlineTitles = [];
        }
      }

      if (doc.chunkRanges && doc.chunkRanges.length > 0) {
        for (let i = 0; i < doc.chunkRanges.length; i += 1) {
          const range = doc.chunkRanges[i];
          const label = `Trang ${range.startPage}–${range.endPage} / ${doc.pageCount}`;
          if (range.completed && i < info.nextChunkIndex) {
            preparedChunks.push({
              label,
              startPage: range.startPage,
              endPage: range.endPage,
              kind: 'pdf_chunk',
            });
          } else {
            const sliced = await slicePdfRange(
              localBlob.data,
              range.startPage,
              range.endPage
            );
            preparedChunks.push({
              label,
              startPage: sliced.startPage,
              endPage: sliced.endPage,
              kind: 'pdf_chunk',
              pdfBase64: sliced.base64,
            });
          }
        }
      } else {
        const chunked = await inspectAndChunkPdf(localBlob.data, {
          pagesPerChunk: 10,
          overlapPages: 1,
          fileName: doc.fileName,
        });
        for (const ch of chunked.chunks) {
          preparedChunks.push({
            label: `Trang ${ch.startPage}–${ch.endPage} / ${chunked.totalPages}`,
            startPage: ch.startPage,
            endPage: ch.endPage,
            kind: 'pdf_chunk',
            pdfBase64: ch.base64,
          });
        }
        nextChunkIndex = Math.min(nextChunkIndex, preparedChunks.length);
        await db.documents.update(doc.id, {
          totalChunks: preparedChunks.length,
          chunkRanges: preparedChunks.map((c, idx) => ({
            startPage: c.startPage,
            endPage: c.endPage,
            completed: idx < nextChunkIndex,
          })),
          updatedAt: Date.now(),
        });
      }
    } else if (doc.fileType === 'image') {
      preparedChunks.push({
        label: 'Ảnh bài tập / ghi chú',
        startPage: 1,
        endPage: 1,
        kind: 'image',
        imageBase64: uint8ArrayToBase64(new Uint8Array(localBlob.data)),
        imageMimeType: localBlob.mimeType || 'image/png',
      });
      nextChunkIndex = 0;
    } else {
      const rawText = new TextDecoder().decode(localBlob.data);
      const slices = splitTextIntoChunks(rawText);
      slices.forEach((slice, idx) => {
        preparedChunks.push({
          label: `Phần ${idx + 1} / ${slices.length}`,
          startPage: idx + 1,
          endPage: idx + 1,
          kind: 'text',
          textContent: slice,
        });
      });
      nextChunkIndex = Math.min(nextChunkIndex, Math.max(0, slices.length - 1));
    }
  } catch (err) {
    return {
      status: 'error',
      createdDocumentIds: [doc.id],
      totalTopicsCreated: existingTopics.length,
      totalQuestionsCreated: existingQuestionsCount,
      warnings: [],
      errorMessage:
        err instanceof Error
          ? err.message
          : 'Không thể tách lại cụm trang PDF từ dữ liệu đã lưu.',
    };
  }

  await db.documents.update(doc.id, {
    status: 'processing',
    updatedAt: Date.now(),
  });

  const virtualFile = new File([], doc.fileName, {
    type: localBlob.mimeType || inferDocumentMimeType(doc.fileName, doc.fileType),
  });

  const reconstructed: IngestionResumeState = {
    remainingFiles: [virtualFile],
    currentFileIndex: 0,
    documentId: doc.id,
    fileType: doc.fileType,
    pdfBuffer,
    outlineTitles,
    preparedChunks,
    nextChunkIndex,
    topicRecords: existingTopics,
    createdDocumentIds: [doc.id],
    totalTopicsCreated: existingTopics.length,
    totalQuestionsCreated: existingQuestionsCount,
    warnings: [],
  };

  return runIngestionPipeline({
    files: [virtualFile],
    config: {
      ...config,
      courseId: config.courseId ?? doc.courseId,
    },
    resumeState: reconstructed,
    signal,
    onProgress,
  });
}

async function ensureLocalDocumentBlob(
  doc: DocumentRecord,
  onStatus?: (msg: string) => void
): Promise<{ data: ArrayBuffer; mimeType: string; fileName: string } | null> {
  const existing = await db.pdfBlobs
    .where('documentId')
    .equals(doc.id)
    .first();
  if (existing) {
    return {
      data: existing.data,
      mimeType: existing.mimeType,
      fileName: existing.fileName,
    };
  }

  if (doc.storagePath) {
    onStatus?.('Đang tải file gốc từ Cloud về máy...');
    const downloaded = await downloadStudyFileFromSupabase(
      doc.storagePath,
      doc.id,
      doc.fileName,
      doc.mimeType || inferDocumentMimeType(doc.fileName, doc.fileType)
    );
    if (!downloaded) {
      throw new Error(
        'Không thể tải tệp gốc từ Cloud (kiểm tra kết nối mạng hoặc đăng nhập Supabase).'
      );
    }
    return {
      data: downloaded.buffer,
      mimeType: downloaded.mimeType,
      fileName: doc.fileName,
    };
  }

  return null;
}

export async function generateMoreQuestionsForChunk(params: {
  documentId: string;
  startPage?: number;
  endPage?: number;
  targetTopicId?: string;
  count?: number;
  includeFeynmanChecks?: boolean;
  difficultyPreset?: GenerationDifficultyPreset;
  customOrder?: string;
  onStatus?: (msg: string) => void;
}): Promise<{ addedCount: number; message: string }> {
  const {
    documentId,
    startPage = 1,
    endPage = 10,
    targetTopicId,
    count = 6,
    includeFeynmanChecks = true,
    difficultyPreset = 'balanced',
    customOrder,
    onStatus,
  } = params;

  if (!hasAnyConfiguredProvider()) {
    throw new Error('Chưa cấu hình API Key AI để sinh thêm câu hỏi.');
  }

  const profile = getActiveProviderProfile();
  const [doc, docTopics] = await Promise.all([
    db.documents.get(documentId),
    db.topics.where('documentId').equals(documentId).sortBy('orderIndex'),
  ]);
  if (!doc) {
    throw new Error('Không tìm thấy thông tin tài liệu.');
  }
  if (docTopics.length === 0) {
    throw new Error('Không tìm thấy chương mục cho tài liệu này.');
  }

  const targetTopic = targetTopicId
    ? docTopics.find((t) => t.id === targetTopicId)
    : undefined;
  const scopedTopics = targetTopic ? [targetTopic] : docTopics;

  const localBlob = await ensureLocalDocumentBlob(doc, onStatus);
  onStatus?.(`${profile.label} đang sinh thêm ${count} câu hỏi...`);

  let prepared: PreparedChunkItem;
  let pdfBuffer: ArrayBuffer | undefined;
  let resolvedStartPage = startPage;
  let resolvedEndPage = endPage;

  if (localBlob && doc.fileType === 'pdf') {
    pdfBuffer = localBlob.data;
    const sliced = await slicePdfRange(localBlob.data, startPage, endPage);
    resolvedStartPage = sliced.startPage;
    resolvedEndPage = sliced.endPage;
    prepared = {
      label: `Trang ${sliced.startPage}–${sliced.endPage}`,
      startPage: sliced.startPage,
      endPage: sliced.endPage,
      kind: 'pdf_chunk',
      pdfBase64: sliced.base64,
    };
  } else if (localBlob && doc.fileType === 'image') {
    resolvedStartPage = 1;
    resolvedEndPage = 1;
    prepared = {
      label: `Ảnh ${doc.fileName}`,
      startPage: 1,
      endPage: 1,
      kind: 'image',
      imageBase64: uint8ArrayToBase64(new Uint8Array(localBlob.data)),
      imageMimeType: localBlob.mimeType || 'image/png',
    };
  } else if (localBlob) {
    const rawText = new TextDecoder().decode(localBlob.data);
    const slices = splitTextIntoChunks(rawText);
    const sliceIdx = Math.min(Math.max(0, startPage - 1), slices.length - 1);
    resolvedStartPage = sliceIdx + 1;
    resolvedEndPage = sliceIdx + 1;
    prepared = {
      label: `${doc.fileName} (Phần ${sliceIdx + 1}/${slices.length})`,
      startPage: resolvedStartPage,
      endPage: resolvedEndPage,
      kind: 'text',
      textContent: slices[sliceIdx],
    };
  } else {
    const contextDigest = scopedTopics
      .map(
        (t) =>
          `## ${t.title}\nTóm tắt: ${t.summary}\nCông thức: ${t.keyFormulasLatex.join('; ')}`
      )
      .join('\n\n');
    resolvedStartPage = 1;
    resolvedEndPage = 1;
    prepared = {
      label: targetTopic ? targetTopic.title : doc.title,
      startPage: 1,
      endPage: 1,
      kind: 'text',
      textContent: `Tài liệu: ${doc.title}\n${doc.summary}\n\n${contextDigest}`,
    };
  }

  const parts = await buildUnifiedPartsForChunk(prepared, profile, pdfBuffer);
  const topicMapByTitle = new Map<string, string>();
  for (const t of docTopics) {
    topicMapByTitle.set(t.title.trim().toLowerCase(), t.id);
  }
  const topicTitlesList = scopedTopics.map((t) => `- ${t.title}`).join('\n');

  const prompt = `Hãy sinh thêm ${count} câu hỏi MỚI (không trùng ý câu cơ bản) từ ${prepared.label}, gán topicTitle phù hợp từ:\n${topicTitlesList}\nVà điền chính xác sourcePage trong [${resolvedStartPage}..${resolvedEndPage}].`;

  const rawBatch = await callProviderStructuredJson<{ questions?: unknown[] }>({
    profile,
    parts: [...parts, { type: 'text', text: prompt }],
    systemInstruction: buildQuestionSystemInstruction(
      count,
      includeFeynmanChecks,
      difficultyPreset,
      customOrder
    ),
    geminiSchema: questionBatchResponseSchema,
    jsonSchemaHint: QUESTION_BATCH_JSON_HINT,
  });

  const validated = validateAndSanitizeAiQuestions(
    Array.isArray(rawBatch.questions) ? rawBatch.questions : [],
    {
      documentId,
      topicMapByTitle,
      fallbackTopicId: targetTopic?.id ?? docTopics[0].id,
      fallbackSourcePage: resolvedStartPage,
    }
  );

  if (validated.validQuestions.length > 0) {
    await db.questions.bulkPut(validated.validQuestions);
    scheduleBackgroundCloudSync();
  }

  return {
    addedCount: validated.validQuestions.length,
    message: `Đã sinh thêm ${validated.validQuestions.length} câu hỏi từ ${prepared.label}.`,
  };
}

export async function deleteDocumentCascade(documentId: string): Promise<void> {
  let topicIds: string[] = [];
  let questionIds: string[] = [];
  let mistakeIds: string[] = [];
  let attemptIds: string[] = [];
  let storagePath: string | undefined;

  await db.transaction(
    'rw',
    [
      db.documents,
      db.topics,
      db.questions,
      db.mistakes,
      db.attempts,
      db.pdfBlobs,
    ],
    async () => {
      const [docRecord, topics, questions, mistakes] = await Promise.all([
        db.documents.get(documentId),
        db.topics.where('documentId').equals(documentId).toArray(),
        db.questions.where('documentId').equals(documentId).toArray(),
        db.mistakes.where('documentId').equals(documentId).toArray(),
      ]);

      storagePath = docRecord?.storagePath;
      topicIds = topics.map((t) => t.id);
      questionIds = questions.map((q) => q.id);
      mistakeIds = mistakes.map((m) => m.id);

      if (questionIds.length > 0) {
        const attempts = await db.attempts
          .where('questionId')
          .anyOf(questionIds)
          .toArray();
        attemptIds = attempts.map((a) => a.id);
        await db.attempts.where('questionId').anyOf(questionIds).delete();
      }

      await db.questions.where('documentId').equals(documentId).delete();
      await db.mistakes.where('documentId').equals(documentId).delete();
      await db.topics.where('documentId').equals(documentId).delete();
      await db.pdfBlobs.where('documentId').equals(documentId).delete();
      await db.documents.delete(documentId);
    }
  );

  try {
    await deleteDocumentFromSupabase({
      documentId,
      topicIds,
      questionIds,
      mistakeIds,
      attemptIds,
      storagePath,
    });
  } catch {
    // Giữ hoạt động xóa cục bộ an toàn kể cả khi offline hoặc chưa cấu hình cloud
  }
}

import { db } from '@/lib/db/dexie';
import { scheduleBackgroundCloudSync } from '@/lib/cloud/syncEngine';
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
  questionsPerChunk: number;
  includeFeynmanChecks: boolean;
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
  preparedChunks: PreparedChunkItem[];
  nextChunkIndex: number;
  topicRecords: TopicRecord[];
  createdDocumentIds: string[];
  totalTopicsCreated: number;
  totalQuestionsCreated: number;
  warnings: string[];
}

export interface IngestionBatchResult {
  status: 'completed' | 'missing_key' | 'quota_paused' | 'aborted' | 'error';
  createdDocumentIds: string[];
  totalTopicsCreated: number;
  totalQuestionsCreated: number;
  warnings: string[];
  resumeState?: IngestionResumeState;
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
      "sourceSection": string | null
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
  includeFeynmanChecks: boolean
): string {
  return `Bạn là Chuyên gia Ra Đề Thi Đại Học & Chẩn Đoán Lỗi Tư Duy.
Hãy phân tích kỹ nội dung học thuật (bao gồm cả hình vẽ, đồ thị, mạch điện, bảng biểu nếu có) và sinh ${questionsPerChunk} câu hỏi chất lượng cao phủ đều 3 mức độ:
- difficulty = 1: Nắm bản chất, điều kiện áp dụng định lý.
- difficulty = 2: Vận dụng giải nhanh, đọc đồ thị/sơ đồ.
- difficulty = 3: Bẫy đề thi cuối kì (nhầm dấu, điều kiện biên, suy biến, đổi đơn vị SI).

Đa dạng hóa 4 định dạng:
- "single_choice": 4 phương án A,B,C,D, đúng 1 đáp án.
- "multi_choice": 4 phương án A,B,C,D, có >= 2 đáp án đúng.
- "short_answer": điền kết quả số/biểu thức ngắn (options = [], correctOptionIds = [], điền numericValue, tolerance, unit, acceptedTexts).
- "spot_the_error": 4 phương án A,B,C,D tương ứng Bước 1..4 của lời giải KaTeX; chỉ định 1 bước BẮT ĐẦU sai logic/dấu/điều kiện biên.

${includeFeynmanChecks ? 'Hãy có ít nhất 1 câu isFeynmanCheck = true (câu hỏi định tính kiểm tra trực giác "Nếu X tăng gấp đôi...").' : 'Đặt isFeynmanCheck = false.'}

QUAN TRỌNG:
- Giữ nguyên ký hiệu, chiều quy ước và công thức đúng như giáo trình gốc.
- Ghi rõ sourcePage (số trang nguồn 1-based) và sourceSection (tên mục/định lý) cho mỗi câu hỏi.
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
  let currentChunks: PreparedChunkItem[] = resumeState?.preparedChunks ?? [];
  let currentChunkIdx = resumeState?.nextChunkIndex ?? 0;
  let currentTopicRecords: TopicRecord[] = resumeState?.topicRecords ?? [];
  let currentFileLabel = '';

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
        Boolean(resumeState) && fileIdx === startFileIdx;

      if (!isResumingThisFile) {
        currentFileType = detectedType;
        currentChunks = [];
        currentChunkIdx = 0;
        currentTopicRecords = [];
        currentPdfBuffer = undefined;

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
        let outlineTitles: string[] = [];

        if (detectedType === 'pdf') {
          const buffer = await file.arrayBuffer();
          currentPdfBuffer = buffer;

          try {
            const info = await getPdfInfoAndOutline(buffer);
            outlineTitles = info.outlineTitles;
          } catch {
            outlineTitles = [];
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
          const base64 = await fileToBase64(file);
          currentChunks.push({
            label: 'Ảnh bài tập / ghi chú',
            startPage: 1,
            endPage: 1,
            kind: 'image',
            imageBase64: base64,
            imageMimeType: file.type || 'image/png',
          });
        } else {
          const text = await file.text();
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
          fileSizeBytes: file.size,
          pageCount,
          status: 'processing',
          processedChunks: 0,
          totalChunks: currentChunks.length,
          summary: 'Đang bóc tách tri thức đa phương thức...',
          chunkRanges,
          updatedAt: Date.now(),
          createdAt: Date.now(),
        };

        await db.documents.put(docRecord);
        if (detectedType === 'pdf' && currentPdfBuffer) {
          await db.pdfBlobs.put({
            id: currentDocId,
            documentId: currentDocId,
            fileName: file.name,
            mimeType: 'application/pdf',
            data: currentPdfBuffer,
            updatedAt: Date.now(),
          });
        }
        createdDocumentIds.push(currentDocId);

        // Bóc tách Bản đồ Chương Mục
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
          outlineTitles.length > 0
            ? `\nMục lục phát hiện trong PDF:\n${outlineTitles.map((t) => `- ${t}`).join('\n')}`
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
            summary: parsedTopics.data.documentSummary || docRecord.summary,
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
              title: `Chủ đề tổng hợp: ${docRecord.title}`,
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
          await db.documents.update(currentDocId, {
            status: 'ready',
            updatedAt: Date.now(),
          });
          return {
            status: 'aborted',
            createdDocumentIds,
            totalTopicsCreated,
            totalQuestionsCreated,
            warnings,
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
            config.includeFeynmanChecks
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
              config.includeFeynmanChecks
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
      }

      await db.documents.update(currentDocId, {
        status: 'ready',
        processedChunks: currentChunks.length,
        updatedAt: Date.now(),
      });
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
      return {
        status: 'aborted',
        createdDocumentIds,
        totalTopicsCreated,
        totalQuestionsCreated,
        warnings,
      };
    }

    if (err instanceof AiQuotaError) {
      if (currentDocId) {
        await db.documents.update(currentDocId, {
          status: 'ready',
          updatedAt: Date.now(),
        });
      }

      const resumeStatePayload: IngestionResumeState = {
        remainingFiles: activeFiles,
        currentFileIndex: currentFileIdx,
        documentId: currentDocId,
        fileType: currentFileType,
        pdfBuffer: currentPdfBuffer,
        preparedChunks: currentChunks,
        nextChunkIndex: currentChunkIdx,
        topicRecords: currentTopicRecords,
        createdDocumentIds,
        totalTopicsCreated,
        totalQuestionsCreated,
        warnings,
      };

      return {
        status: 'quota_paused',
        createdDocumentIds,
        totalTopicsCreated,
        totalQuestionsCreated,
        warnings,
        resumeState: resumeStatePayload,
        quotaError: {
          statusCode: err.statusCode,
          providerLabel: err.providerLabel,
          message: err.message,
          pausedAtLabel: currentFileLabel || 'Cụm hiện tại',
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

    return {
      status: 'error',
      createdDocumentIds,
      totalTopicsCreated,
      totalQuestionsCreated,
      warnings,
      errorMessage:
        err instanceof Error
          ? err.message
          : 'Lỗi không xác định trong quá trình bóc tách tài liệu.',
    };
  }
}

export async function generateMoreQuestionsForChunk(params: {
  documentId: string;
  startPage: number;
  endPage: number;
  count?: number;
  includeFeynmanChecks?: boolean;
}): Promise<{ addedCount: number; message: string }> {
  const {
    documentId,
    startPage,
    endPage,
    count = 6,
    includeFeynmanChecks = true,
  } = params;

  if (!hasAnyConfiguredProvider()) {
    throw new Error('Chưa cấu hình API Key AI để sinh thêm câu hỏi.');
  }

  const profile = getActiveProviderProfile();
  const docTopics = await db.topics
    .where('documentId')
    .equals(documentId)
    .toArray();
  if (docTopics.length === 0) {
    throw new Error('Không tìm thấy chương mục cho tài liệu này.');
  }

  const pdfBlob = await db.pdfBlobs.where('documentId').equals(documentId).first();
  if (!pdfBlob) {
    throw new Error(
      'Không tìm thấy tệp PDF gốc cục bộ cho tài liệu này (tài liệu văn bản/demo không thể cắt trang PDF).'
    );
  }

  const sliced = await slicePdfRange(pdfBlob.data, startPage, endPage);
  const prepared: PreparedChunkItem = {
    label: `Trang ${sliced.startPage}–${sliced.endPage}`,
    startPage: sliced.startPage,
    endPage: sliced.endPage,
    kind: 'pdf_chunk',
    pdfBase64: sliced.base64,
  };

  const parts = await buildUnifiedPartsForChunk(prepared, profile, pdfBlob.data);
  const topicMapByTitle = new Map<string, string>();
  for (const t of docTopics) {
    topicMapByTitle.set(t.title.trim().toLowerCase(), t.id);
  }
  const topicTitlesList = docTopics.map((t) => `- ${t.title}`).join('\n');

  const prompt = `Hãy sinh thêm ${count} câu hỏi MỚI (không trùng ý câu cơ bản) từ ${prepared.label}, gán topicTitle phù hợp từ:\n${topicTitlesList}\nVà điền chính xác sourcePage trong [${sliced.startPage}..${sliced.endPage}].`;

  const rawBatch = await callProviderStructuredJson<{ questions?: unknown[] }>({
    profile,
    parts: [...parts, { type: 'text', text: prompt }],
    systemInstruction: buildQuestionSystemInstruction(
      count,
      includeFeynmanChecks
    ),
    geminiSchema: questionBatchResponseSchema,
    jsonSchemaHint: QUESTION_BATCH_JSON_HINT,
  });

  const validated = validateAndSanitizeAiQuestions(
    Array.isArray(rawBatch.questions) ? rawBatch.questions : [],
    {
      documentId,
      topicMapByTitle,
      fallbackTopicId: docTopics[0].id,
      fallbackSourcePage: sliced.startPage,
    }
  );

  if (validated.validQuestions.length > 0) {
    await db.questions.bulkPut(validated.validQuestions);
  }

  return {
    addedCount: validated.validQuestions.length,
    message: `Đã sinh thêm ${validated.validQuestions.length} câu hỏi từ ${prepared.label}.`,
  };
}

export async function deleteDocumentCascade(documentId: string): Promise<void> {
  await db.transaction(
    'rw',
    [db.documents, db.topics, db.questions, db.mistakes, db.pdfBlobs],
    async () => {
      await db.questions.where('documentId').equals(documentId).delete();
      await db.mistakes.where('documentId').equals(documentId).delete();
      await db.topics.where('documentId').equals(documentId).delete();
      await db.pdfBlobs.where('documentId').equals(documentId).delete();
      await db.documents.delete(documentId);
    }
  );
}

import type { User } from '@supabase/supabase-js';
import { db, ensureUserStats } from '@/lib/db/dexie';
import { getSupabaseClient } from '@/lib/cloud/supabaseClient';
import {
  mergeCourseLists,
  mergeCustomFlashcards,
  mergeFlashcardReviews,
} from '@/lib/engine/courseManager';
import { mergePetBonds } from '@/lib/engine/petDepth';
import type {
  AttemptRecord,
  DocumentRecord,
  MistakeRecord,
  QuestionRecord,
  StudySessionRecord,
  TopicRecord,
  UserStatsRecord,
} from '@/types/arena';

const LAST_SYNC_STORAGE_KEY = 'examforge_last_cloud_sync_at';
export const MAX_CLOUD_FILE_BYTES = 45 * 1024 * 1024;

function isMissingTableError(
  error: { code?: string; message?: string } | null | undefined
): boolean {
  if (!error) return false;
  if (error.code === '42P01' || error.code === 'PGRST205') return true;
  const msg = (error.message ?? '').toLowerCase();
  return (
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache')
  );
}

function resolveFileExtension(fileName: string, mimeType: string): string {
  const match = /\.([a-zA-Z0-9]{1,8})$/.exec(fileName.trim());
  if (match) {
    return match[1].toLowerCase();
  }
  const mimeLower = mimeType.toLowerCase();
  if (mimeLower.includes('png')) return 'png';
  if (mimeLower.includes('jpeg') || mimeLower.includes('jpg')) return 'jpg';
  if (mimeLower.includes('webp')) return 'webp';
  if (mimeLower.includes('markdown')) return 'md';
  if (mimeLower.includes('json')) return 'json';
  if (mimeLower.includes('text')) return 'txt';
  return 'pdf';
}

export function buildStudyStoragePath(
  userId: string,
  documentId: string,
  fileName: string,
  mimeType: string
): string {
  const ext = resolveFileExtension(fileName, mimeType);
  return `${userId}/${documentId}.${ext}`;
}

export function inferDocumentMimeType(
  fileName: string,
  fileType: DocumentRecord['fileType'],
  explicitMime?: string
): string {
  if (explicitMime) return explicitMime;
  if (fileType === 'pdf') return 'application/pdf';
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'text/markdown';
  if (lower.endsWith('.json')) return 'application/json';
  return 'text/plain';
}

export function getStoredLastSyncAt(): number | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(LAST_SYNC_STORAGE_KEY);
  const num = raw ? Number(raw) : NaN;
  return Number.isFinite(num) ? num : null;
}

function saveLastSyncAt(ts: number): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LAST_SYNC_STORAGE_KEY, String(ts));
}

export async function getCurrentCloudUser(): Promise<User | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getUser();
  return data.user ?? null;
}

export async function signInWithPassword(
  email: string,
  password: string
): Promise<User> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa cấu hình biến môi trường Supabase.');
  }
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error || !data.user) {
    throw new Error(error?.message || 'Đăng nhập thất bại.');
  }
  return data.user;
}

export async function signUpWithPassword(
  email: string,
  password: string
): Promise<{ user: User | null; needsEmailConfirm: boolean }> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa cấu hình biến môi trường Supabase.');
  }
  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
  });
  if (error) {
    throw new Error(error.message);
  }
  return {
    user: data.user ?? null,
    needsEmailConfirm: !data.session,
  };
}

export async function sendMagicLink(email: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa cấu hình biến môi trường Supabase.');
  }
  const redirectTo =
    typeof window !== 'undefined' ? window.location.origin : undefined;
  const { error } = await client.auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: redirectTo },
  });
  if (error) {
    throw new Error(error.message);
  }
}

export async function signOutCloud(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}

type SyncClient = NonNullable<ReturnType<typeof getSupabaseClient>>;

const SUPABASE_PAGE_SIZE = 1000;
const SUPABASE_BATCH_SIZE = 200;

let inFlightSyncPromise: Promise<{
  syncedAt: number;
  pushedCount: number;
  pulledCount: number;
}> | null = null;
let inFlightSyncUserId: string | null = null;

async function fetchAllUserRows<T>(
  client: SyncClient,
  table: string,
  columns: string,
  userId: string
): Promise<T[]> {
  const rows: T[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await client
      .from(table)
      .select(columns)
      .eq('user_id', userId)
      .order('id', { ascending: true })
      .range(from, from + SUPABASE_PAGE_SIZE - 1);

    if (error) throw new Error(error.message);
    const page = (data ?? []) as T[];
    rows.push(...page);

    if (page.length < SUPABASE_PAGE_SIZE) {
      break;
    }
    from += SUPABASE_PAGE_SIZE;
  }

  return rows;
}

async function upsertInBatches(
  client: SyncClient,
  table: string,
  rows: Array<Record<string, unknown>>
): Promise<void> {
  for (let i = 0; i < rows.length; i += SUPABASE_BATCH_SIZE) {
    const batch = rows.slice(i, i + SUPABASE_BATCH_SIZE);
    const { error } = await client.from(table).upsert(batch);
    if (error) throw new Error(error.message);
  }
}

async function deleteIdsInBatches(
  client: SyncClient,
  table: string,
  userId: string,
  ids: string[]
): Promise<void> {
  if (ids.length === 0) return;
  for (let i = 0; i < ids.length; i += SUPABASE_BATCH_SIZE) {
    const batch = ids.slice(i, i + SUPABASE_BATCH_SIZE);
    const { error } = await client
      .from(table)
      .delete()
      .eq('user_id', userId)
      .in('id', batch);
    if (error) throw new Error(error.message);
  }
}

/**
 * Xóa vĩnh viễn tài liệu & dữ liệu liên quan khỏi Supabase khi xóa ở Thư viện
 * để tránh Cloud Sync kéo lại dữ liệu cũ về máy.
 */
export async function deleteDocumentFromSupabase(params: {
  documentId: string;
  topicIds: string[];
  questionIds: string[];
  mistakeIds: string[];
  attemptIds: string[];
  storagePath?: string;
}): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const user = await getCurrentCloudUser();
  if (!user) return;

  await deleteIdsInBatches(client, 'subjects', user.id, [
    params.documentId,
    ...params.topicIds,
  ]);
  await deleteIdsInBatches(client, 'questions', user.id, params.questionIds);
  await deleteIdsInBatches(client, 'review_progress', user.id, [
    ...params.mistakeIds,
    ...params.attemptIds,
  ]);

  const { error: studyDocErr } = await client
    .from('study_documents')
    .delete()
    .eq('user_id', user.id)
    .eq('id', params.documentId);
  if (studyDocErr && !isMissingTableError(studyDocErr)) {
    throw new Error(studyDocErr.message);
  }

  const pathsToRemove = Array.from(
    new Set(
      [params.storagePath, `${user.id}/${params.documentId}.pdf`].filter(
        (p): p is string => Boolean(p)
      )
    )
  );
  await client.storage.from('study-pdfs').remove(pathsToRemove);
}

function buildStudyDocUpsertRow(
  userId: string,
  doc: DocumentRecord,
  storagePath: string,
  mimeType: string,
  docTopics: TopicRecord[]
): Record<string, unknown> {
  return {
    id: doc.id,
    user_id: userId,
    subject_id: doc.id,
    file_name: doc.fileName,
    mime_type: mimeType,
    file_size: doc.fileSizeBytes,
    page_count: doc.pageCount,
    storage_path: storagePath,
    chapters_json: docTopics,
    updated_at: doc.updatedAt ?? doc.createdAt,
  };
}

export async function uploadStudyDocumentToSupabase(params: {
  doc: DocumentRecord;
  blobData: ArrayBuffer;
  mimeType: string;
  topics: TopicRecord[];
}): Promise<{
  status: 'synced' | 'local' | 'too_large' | 'error';
  storagePath?: string;
  warning?: string;
}> {
  const { doc, blobData, mimeType, topics } = params;
  if (doc.fileType === 'demo') {
    return { status: 'local' };
  }

  if (blobData.byteLength > MAX_CLOUD_FILE_BYTES) {
    const sizeMb = (blobData.byteLength / (1024 * 1024)).toFixed(1);
    await db.documents.update(doc.id, {
      mimeType,
      cloudFileStatus: 'too_large',
      updatedAt: Date.now(),
    });
    return {
      status: 'too_large',
      warning: `Tệp "${doc.fileName}" (${sizeMb} MB) vượt ngưỡng 45 MB của Supabase Free nên chỉ lưu cục bộ trên máy này.`,
    };
  }

  const client = getSupabaseClient();
  if (!client) return { status: 'local' };
  const user = await getCurrentCloudUser();
  if (!user) return { status: 'local' };

  await db.documents.update(doc.id, {
    mimeType,
    cloudFileStatus: 'uploading',
  });

  const storagePath =
    doc.storagePath ||
    buildStudyStoragePath(user.id, doc.id, doc.fileName, mimeType);

  const { error: uploadErr } = await client.storage
    .from('study-pdfs')
    .upload(storagePath, blobData, {
      contentType: mimeType,
      upsert: true,
    });

  if (uploadErr) {
    await db.documents.update(doc.id, {
      mimeType,
      cloudFileStatus: 'error',
    });
    return {
      status: 'error',
      warning: `Không thể tải file "${doc.fileName}" lên Cloud: ${uploadErr.message}`,
    };
  }

  const now = Date.now();
  const updatedDoc: DocumentRecord = {
    ...doc,
    mimeType,
    storagePath,
    cloudFileStatus: 'synced',
    updatedAt: now,
  };

  await db.documents.update(doc.id, {
    mimeType,
    storagePath,
    cloudFileStatus: 'synced',
    updatedAt: now,
  });

  const { error: metaErr } = await client
    .from('study_documents')
    .upsert(
      buildStudyDocUpsertRow(user.id, updatedDoc, storagePath, mimeType, topics)
    );
  if (metaErr && !isMissingTableError(metaErr)) {
    return {
      status: 'synced',
      storagePath,
      warning: `File đã lên Cloud Storage nhưng lỗi ghi metadata study_documents: ${metaErr.message}`,
    };
  }

  return { status: 'synced', storagePath };
}

/**
 * Đồng bộ 2 chiều Local-First (IndexedDB <-> Supabase) theo chiến lược Latest `updated_at` wins.
 * Có khóa chống chạy đè (mutex), phân trang >1.000 dòng và đọc lịch sử mới nhất theo thời gian.
 */
export async function syncAllWithSupabase(userId: string): Promise<{
  syncedAt: number;
  pushedCount: number;
  pulledCount: number;
}> {
  if (inFlightSyncPromise && inFlightSyncUserId === userId) {
    return inFlightSyncPromise;
  }

  inFlightSyncUserId = userId;
  inFlightSyncPromise = executeSyncAllWithSupabase(userId).finally(() => {
    if (inFlightSyncUserId === userId) {
      inFlightSyncPromise = null;
      inFlightSyncUserId = null;
    }
  });

  return inFlightSyncPromise;
}

async function executeSyncAllWithSupabase(userId: string): Promise<{
  syncedAt: number;
  pushedCount: number;
  pulledCount: number;
}> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase chưa được cấu hình.');
  }

  await ensureUserStats();

  const [
    localDocs,
    localTopics,
    localQuestions,
    localMistakes,
    recentLocalAttempts,
    localAttemptKeys,
    recentLocalSessions,
    allLocalSessions,
    localStats,
    localPdfBlobs,
  ] = await Promise.all([
    db.documents.toArray(),
    db.topics.toArray(),
    db.questions.toArray(),
    db.mistakes.toArray(),
    db.attempts.orderBy('createdAt').reverse().limit(150).toArray(),
    db.attempts.toCollection().primaryKeys(),
    db.studySessions.orderBy('startedAt').reverse().limit(60).toArray(),
    db.studySessions.toArray(),
    db.userStats.get('singleton'),
    db.pdfBlobs.toArray(),
  ]);

  const localDocMap = new Map(localDocs.map((d) => [d.id, d]));
  const localTopicMap = new Map(localTopics.map((t) => [t.id, t]));
  const localQuestionMap = new Map(localQuestions.map((q) => [q.id, q]));
  const localMistakeMap = new Map(localMistakes.map((m) => [m.id, m]));
  const localAttemptIdSet = new Set(localAttemptKeys.map((k) => String(k)));
  const localSessionMap = new Map(allLocalSessions.map((s) => [s.id, s]));

  let pushedCount = 0;
  let pulledCount = 0;

  // 1. Sync original study file binaries (PDF, ảnh, md, txt; bỏ qua demo & >45MB)
  for (const blob of localPdfBlobs) {
    const docMatch = localDocMap.get(blob.documentId);
    if (!docMatch || docMatch.fileType === 'demo') continue;
    if (blob.data.byteLength > MAX_CLOUD_FILE_BYTES) {
      if (docMatch.cloudFileStatus !== 'too_large') {
        docMatch.cloudFileStatus = 'too_large';
        await db.documents.update(docMatch.id, {
          cloudFileStatus: 'too_large',
        });
      }
      continue;
    }

    const mimeType = inferDocumentMimeType(
      blob.fileName,
      docMatch.fileType,
      blob.mimeType || docMatch.mimeType
    );
    const storagePath =
      docMatch.storagePath ||
      buildStudyStoragePath(userId, blob.documentId, blob.fileName, mimeType);

    if (!docMatch.storagePath || docMatch.cloudFileStatus !== 'synced') {
      const { error: uploadErr } = await client.storage
        .from('study-pdfs')
        .upload(storagePath, blob.data, {
          contentType: mimeType,
          upsert: true,
        });
      if (!uploadErr) {
        docMatch.storagePath = storagePath;
        docMatch.mimeType = mimeType;
        docMatch.cloudFileStatus = 'synced';
        docMatch.updatedAt = Date.now();
        await db.documents.update(docMatch.id, {
          storagePath,
          mimeType,
          cloudFileStatus: 'synced',
          updatedAt: docMatch.updatedAt,
        });
      }
    }
  }

  // 2. Sync subjects (documents + topics)
  const remoteSubjects = await fetchAllUserRows<{
    id: string;
    kind: 'document' | 'topic';
    payload: unknown;
    updated_at: number | string;
  }>(client, 'subjects', 'id, kind, document_id, title, payload, updated_at', userId);

  const remoteSubjectMap = new Map(remoteSubjects.map((r) => [r.id, r]));

  const subjectUpserts: Array<Record<string, unknown>> = [];
  const docsToPut: DocumentRecord[] = [];
  const topicsToPut: TopicRecord[] = [];

  for (const doc of localDocs) {
    if (doc.fileType === 'demo') continue;
    const localTs = doc.updatedAt ?? doc.createdAt;
    const remote = remoteSubjectMap.get(doc.id);
    if (!remote || localTs > Number(remote.updated_at)) {
      subjectUpserts.push({
        id: doc.id,
        user_id: userId,
        kind: 'document',
        document_id: doc.id,
        title: doc.title,
        payload: doc,
        updated_at: localTs,
      });
    }
  }

  for (const topic of localTopics) {
    if (topic.documentId.startsWith('doc-demo-')) continue;
    const localTs = topic.updatedAt ?? 1;
    const remote = remoteSubjectMap.get(topic.id);
    if (!remote || localTs > Number(remote.updated_at)) {
      subjectUpserts.push({
        id: topic.id,
        user_id: userId,
        kind: 'topic',
        document_id: topic.documentId,
        title: topic.title,
        payload: topic,
        updated_at: localTs,
      });
    }
  }

  for (const r of remoteSubjects) {
    const remoteTs = Number(r.updated_at);
    if (r.kind === 'document') {
      const localDoc = localDocMap.get(r.id);
      const localTs = localDoc ? (localDoc.updatedAt ?? localDoc.createdAt) : 0;
      if (!localDoc || remoteTs > localTs) {
        docsToPut.push(r.payload as DocumentRecord);
      }
    } else if (r.kind === 'topic') {
      const localTopic = localTopicMap.get(r.id);
      const localTs = localTopic ? (localTopic.updatedAt ?? 0) : 0;
      if (!localTopic || remoteTs > localTs) {
        topicsToPut.push(r.payload as TopicRecord);
      }
    }
  }

  if (subjectUpserts.length > 0) {
    await upsertInBatches(client, 'subjects', subjectUpserts);
    pushedCount += subjectUpserts.length;
  }

  // 2b. Sync study_documents (metadata file gốc + chapters_json, bỏ qua êm nếu bảng chưa tạo)
  try {
    const remoteStudyDocs = await fetchAllUserRows<{
      id: string;
      subject_id: string;
      file_name: string;
      mime_type: string;
      file_size: number | string;
      page_count: number;
      storage_path: string;
      chapters_json: unknown;
      updated_at: number | string;
    }>(
      client,
      'study_documents',
      'id, subject_id, file_name, mime_type, file_size, page_count, storage_path, chapters_json, updated_at',
      userId
    );

    const remoteStudyMap = new Map(remoteStudyDocs.map((r) => [r.id, r]));
    const studyUpserts: Array<Record<string, unknown>> = [];
    const topicsByDoc = new Map<string, TopicRecord[]>();
    for (const t of localTopics) {
      const list = topicsByDoc.get(t.documentId) ?? [];
      list.push(t);
      topicsByDoc.set(t.documentId, list);
    }

    for (const doc of localDocs) {
      if (doc.fileType === 'demo' || !doc.storagePath) continue;
      const localTs = doc.updatedAt ?? doc.createdAt;
      const remote = remoteStudyMap.get(doc.id);
      if (!remote || localTs > Number(remote.updated_at)) {
        const mime = inferDocumentMimeType(
          doc.fileName,
          doc.fileType,
          doc.mimeType
        );
        studyUpserts.push(
          buildStudyDocUpsertRow(
            userId,
            doc,
            doc.storagePath,
            mime,
            topicsByDoc.get(doc.id) ?? []
          )
        );
      }
    }

    const pulledDocIdSet = new Set(docsToPut.map((d) => d.id));
    const pulledTopicIdSet = new Set(topicsToPut.map((t) => t.id));

    for (const r of remoteStudyDocs) {
      const remoteTs = Number(r.updated_at);
      const localDoc = localDocMap.get(r.id);
      const localTs = localDoc ? (localDoc.updatedAt ?? localDoc.createdAt) : 0;

      if (!pulledDocIdSet.has(r.id) && (!localDoc || remoteTs > localTs)) {
        const lowerName = r.file_name.toLowerCase();
        const inferredFileType: DocumentRecord['fileType'] =
          r.mime_type === 'application/pdf' || lowerName.endsWith('.pdf')
            ? 'pdf'
            : r.mime_type.startsWith('image/') ||
                /\.(png|jpe?g|webp)$/.test(lowerName)
              ? 'image'
              : lowerName.endsWith('.md') || lowerName.endsWith('.markdown')
                ? 'markdown'
                : 'text';

        docsToPut.push({
          id: r.id,
          title: localDoc?.title ?? r.file_name.replace(/\.[^.]+$/, ''),
          fileName: r.file_name,
          fileType: localDoc?.fileType ?? inferredFileType,
          mimeType: r.mime_type,
          fileSizeBytes: Number(r.file_size) || localDoc?.fileSizeBytes || 0,
          pageCount: Math.max(1, Number(r.page_count) || 1),
          status: 'ready',
          processedChunks: localDoc?.processedChunks ?? 1,
          totalChunks: localDoc?.totalChunks ?? 1,
          summary:
            localDoc?.summary ??
            'Tài liệu đã đồng bộ từ Cloud (tự động tải file gốc khi sinh thêm câu hỏi).',
          storagePath: r.storage_path,
          cloudFileStatus: 'synced',
          chunkRanges: localDoc?.chunkRanges,
          updatedAt: remoteTs,
          createdAt: localDoc?.createdAt ?? remoteTs,
        });
        pulledDocIdSet.add(r.id);
      } else if (pulledDocIdSet.has(r.id) && r.storage_path) {
        const idx = docsToPut.findIndex((d) => d.id === r.id);
        if (idx >= 0 && !docsToPut[idx].storagePath) {
          docsToPut[idx] = {
            ...docsToPut[idx],
            storagePath: r.storage_path,
            mimeType: docsToPut[idx].mimeType ?? r.mime_type,
            cloudFileStatus: 'synced',
          };
        }
      } else if (localDoc && !localDoc.storagePath && r.storage_path) {
        docsToPut.push({
          ...localDoc,
          storagePath: r.storage_path,
          mimeType: localDoc.mimeType ?? r.mime_type,
          cloudFileStatus: 'synced',
          updatedAt: Math.max(localTs, remoteTs),
        });
      }

      if (Array.isArray(r.chapters_json)) {
        for (const ch of r.chapters_json) {
          const topic = ch as Partial<TopicRecord>;
          if (
            topic?.id &&
            topic?.title &&
            !localTopicMap.has(topic.id) &&
            !pulledTopicIdSet.has(topic.id)
          ) {
            topicsToPut.push({
              id: topic.id,
              documentId: topic.documentId ?? r.id,
              title: topic.title,
              orderIndex: topic.orderIndex ?? 0,
              priorityTag: topic.priorityTag ?? 'core',
              keyFormulasLatex: Array.isArray(topic.keyFormulasLatex)
                ? topic.keyFormulasLatex
                : [],
              summary: topic.summary ?? '',
              masteryScore: topic.masteryScore ?? 0,
              totalAttempts: topic.totalAttempts ?? 0,
              avgResponseMs: topic.avgResponseMs ?? 0,
              updatedAt: topic.updatedAt ?? remoteTs,
            });
            pulledTopicIdSet.add(topic.id);
          }
        }
      }
    }

    if (studyUpserts.length > 0) {
      await upsertInBatches(client, 'study_documents', studyUpserts);
      pushedCount += studyUpserts.length;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (!isMissingTableError({ message: msg })) {
      throw err;
    }
  }

  // 3. Sync questions (bao gồm các câu demo được sửa tay hoặc câu tự nạp)
  const remoteQuestions = await fetchAllUserRows<{
    id: string;
    payload: unknown;
    updated_at: number | string;
  }>(client, 'questions', 'id, payload, updated_at', userId);

  const remoteQMap = new Map(remoteQuestions.map((q) => [q.id, q]));
  const qUpserts: Array<Record<string, unknown>> = [];
  const qToPut: QuestionRecord[] = [];

  for (const q of localQuestions) {
    if (q.id.startsWith('q-demo-') && !q.manuallyEdited) continue;
    const remote = remoteQMap.get(q.id);
    if (!remote || q.updatedAt > Number(remote.updated_at)) {
      qUpserts.push({
        id: q.id,
        user_id: userId,
        document_id: q.documentId,
        topic_id: q.topicId,
        source_page: q.sourcePage ?? null,
        source_section: q.sourceSection ?? null,
        manually_edited: Boolean(q.manuallyEdited),
        payload: q,
        updated_at: q.updatedAt,
      });
    }
  }

  for (const r of remoteQuestions) {
    const local = localQuestionMap.get(r.id);
    if (!local || Number(r.updated_at) > local.updatedAt) {
      qToPut.push(r.payload as QuestionRecord);
    }
  }

  if (qUpserts.length > 0) {
    await upsertInBatches(client, 'questions', qUpserts);
    pushedCount += qUpserts.length;
  }

  // 4. Sync review_progress (mistakes, attempts, study_sessions, user_stats)
  const remoteProgress = await fetchAllUserRows<{
    id: string;
    kind: 'mistake' | 'attempt' | 'session' | 'user_stats';
    payload: unknown;
    updated_at: number | string;
  }>(client, 'review_progress', 'id, kind, payload, updated_at', userId);

  const remoteProgMap = new Map(remoteProgress.map((p) => [p.id, p]));

  const progUpserts: Array<Record<string, unknown>> = [];
  const mistakesToPut: MistakeRecord[] = [];
  const attemptsToPut: AttemptRecord[] = [];
  const sessionsToPut: StudySessionRecord[] = [];
  let statsToPut: UserStatsRecord | null = null;

  for (const m of localMistakes) {
    const localTs = m.updatedAt ?? m.lastMistakeAt;
    const remote = remoteProgMap.get(m.id);
    if (!remote || localTs > Number(remote.updated_at)) {
      progUpserts.push({
        id: m.id,
        user_id: userId,
        kind: 'mistake',
        question_id: m.questionId,
        response_time_ms: m.avgResponseMs ?? null,
        next_review_at: m.nextReviewAt,
        payload: m,
        updated_at: localTs,
      });
    }
  }

  for (const att of recentLocalAttempts) {
    if (!remoteProgMap.has(att.id)) {
      progUpserts.push({
        id: att.id,
        user_id: userId,
        kind: 'attempt',
        question_id: att.questionId,
        response_time_ms: att.timeSpentMs,
        next_review_at: null,
        payload: att,
        updated_at: att.createdAt,
      });
    }
  }

  for (const sess of recentLocalSessions) {
    const ts = sess.completedAt ?? sess.startedAt;
    const remote = remoteProgMap.get(sess.id);
    if (!remote || ts > Number(remote.updated_at)) {
      progUpserts.push({
        id: sess.id,
        user_id: userId,
        kind: 'session',
        question_id: null,
        response_time_ms: sess.durationMs,
        next_review_at: null,
        payload: sess,
        updated_at: ts,
      });
    }
  }

  if (localStats) {
    const localTs = localStats.updatedAt ?? 1;
    const remote = remoteProgMap.get('singleton');
    if (!remote || localTs > Number(remote.updated_at)) {
      progUpserts.push({
        id: 'singleton',
        user_id: userId,
        kind: 'user_stats',
        question_id: null,
        response_time_ms: null,
        next_review_at: null,
        payload: localStats,
        updated_at: localTs,
      });
    }
  }

  for (const r of remoteProgress) {
    const rTs = Number(r.updated_at);
    if (r.kind === 'mistake') {
      const local = localMistakeMap.get(r.id);
      if (!local || rTs > (local.updatedAt ?? local.lastMistakeAt)) {
        mistakesToPut.push(r.payload as MistakeRecord);
      }
    } else if (r.kind === 'attempt') {
      if (!localAttemptIdSet.has(r.id)) {
        attemptsToPut.push(r.payload as AttemptRecord);
      }
    } else if (r.kind === 'session') {
      const local = localSessionMap.get(r.id);
      if (!local || rTs > (local.completedAt ?? local.startedAt)) {
        sessionsToPut.push(r.payload as StudySessionRecord);
      }
    } else if (r.kind === 'user_stats') {
      const remoteStats = r.payload as UserStatsRecord;
      const localTs = localStats?.updatedAt ?? 0;
      const mergedOwnedPets = Array.from(
        new Set([
          ...(localStats?.ownedPetIds ?? []),
          ...(remoteStats.ownedPetIds ?? []),
        ])
      );
      const mergedPetBonds = mergePetBonds(
        localStats?.petBonds,
        remoteStats.petBonds
      );
      const hasNewRemotePet =
        mergedOwnedPets.length > (localStats?.ownedPetIds?.length ?? 0);
      const hasNewRemotePetBonds =
        Object.keys(remoteStats.petBonds ?? {}).length > 0 &&
        JSON.stringify(mergedPetBonds) !==
          JSON.stringify(localStats?.petBonds ?? {});
      const mergedCourses = mergeCourseLists(
        localStats?.courses,
        remoteStats.courses
      );
      const mergedCustomFlashcards = mergeCustomFlashcards(
        localStats?.customFlashcards,
        remoteStats.customFlashcards
      );
      const mergedFlashcardReviews = mergeFlashcardReviews(
        localStats?.flashcardReviews,
        remoteStats.flashcardReviews
      );
      const hasNewRemoteCourses =
        (remoteStats.courses?.length ?? 0) > 0 &&
        JSON.stringify(mergedCourses) !==
          JSON.stringify(localStats?.courses ?? []);
      const hasNewRemoteFlashcards =
        ((remoteStats.customFlashcards?.length ?? 0) > 0 &&
          JSON.stringify(mergedCustomFlashcards) !==
            JSON.stringify(localStats?.customFlashcards ?? [])) ||
        (Object.keys(remoteStats.flashcardReviews ?? {}).length > 0 &&
          JSON.stringify(mergedFlashcardReviews) !==
            JSON.stringify(localStats?.flashcardReviews ?? {}));

      if (
        !localStats ||
        rTs > localTs ||
        remoteStats.totalXp > localStats.totalXp ||
        (remoteStats.blitzHighScore ?? 0) > (localStats.blitzHighScore ?? 0) ||
        hasNewRemotePet ||
        hasNewRemotePetBonds ||
        hasNewRemoteCourses ||
        hasNewRemoteFlashcards
      ) {
        const remoteWins = !localStats || rTs >= localTs;
        const maxTotalXp = Math.max(
          localStats?.totalXp ?? 0,
          remoteStats.totalXp
        );
        const resolvedSpendableXp = remoteWins
          ? (remoteStats.spendableXp ?? localStats?.spendableXp ?? maxTotalXp)
          : (localStats?.spendableXp ?? remoteStats.spendableXp ?? maxTotalXp);
        const resolvedEquippedPetId = remoteWins
          ? remoteStats.equippedPetId !== undefined
            ? remoteStats.equippedPetId
            : (localStats?.equippedPetId ?? null)
          : localStats?.equippedPetId !== undefined
            ? localStats.equippedPetId
            : (remoteStats.equippedPetId ?? null);

        statsToPut = {
          ...(localStats ?? remoteStats),
          ...remoteStats,
          totalXp: maxTotalXp,
          spendableXp: Math.max(0, resolvedSpendableXp),
          ownedPetIds: mergedOwnedPets,
          petBonds: mergedPetBonds,
          equippedPetId:
            resolvedEquippedPetId &&
            mergedOwnedPets.includes(resolvedEquippedPetId)
              ? resolvedEquippedPetId
              : null,
          courses: mergedCourses,
          customFlashcards: mergedCustomFlashcards,
          flashcardReviews: mergedFlashcardReviews,
          bestCombo: Math.max(
            localStats?.bestCombo ?? 0,
            remoteStats.bestCombo
          ),
          bossesDefeated: Math.max(
            localStats?.bossesDefeated ?? 0,
            remoteStats.bossesDefeated
          ),
          blitzHighScore: Math.max(
            localStats?.blitzHighScore ?? 0,
            remoteStats.blitzHighScore ?? 0
          ),
          lastStudyAt:
            Math.max(
              localStats?.lastStudyAt ?? 0,
              remoteStats.lastStudyAt ?? 0
            ) || undefined,
        };
      }
    }
  }

  if (progUpserts.length > 0) {
    await upsertInBatches(client, 'review_progress', progUpserts);
    pushedCount += progUpserts.length;
  }

  const hasPulledWrites =
    docsToPut.length > 0 ||
    topicsToPut.length > 0 ||
    qToPut.length > 0 ||
    mistakesToPut.length > 0 ||
    attemptsToPut.length > 0 ||
    sessionsToPut.length > 0 ||
    statsToPut !== null;

  if (hasPulledWrites) {
    await db.transaction(
      'rw',
      [
        db.documents,
        db.topics,
        db.questions,
        db.mistakes,
        db.attempts,
        db.studySessions,
        db.userStats,
      ],
      async () => {
        if (docsToPut.length > 0) {
          await db.documents.bulkPut(docsToPut);
          pulledCount += docsToPut.length;
        }
        if (topicsToPut.length > 0) {
          await db.topics.bulkPut(topicsToPut);
          pulledCount += topicsToPut.length;
        }
        if (qToPut.length > 0) {
          await db.questions.bulkPut(qToPut);
          pulledCount += qToPut.length;
        }
        if (mistakesToPut.length > 0) {
          await db.mistakes.bulkPut(mistakesToPut);
          pulledCount += mistakesToPut.length;
        }
        if (attemptsToPut.length > 0) {
          await db.attempts.bulkPut(attemptsToPut);
          pulledCount += attemptsToPut.length;
        }
        if (sessionsToPut.length > 0) {
          await db.studySessions.bulkPut(sessionsToPut);
          pulledCount += sessionsToPut.length;
        }
        if (statsToPut) {
          await db.userStats.put(statsToPut);
          pulledCount += 1;
        }
      }
    );
  }

  const syncedAt = Date.now();
  saveLastSyncAt(syncedAt);
  return { syncedAt, pushedCount, pulledCount };
}

let backgroundSyncTimer: number | null = null;

/**
 * Đặt lịch đồng bộ ngầm sau 2.5 giây khi có thay đổi cục bộ (làm bài, sửa đề, nạp PDF).
 * Không bao giờ ném lỗi ra UI khi chưa cấu hình Supabase hoặc đang offline.
 */
export function scheduleBackgroundCloudSync(): void {
  if (typeof window === 'undefined') return;
  if (!navigator.onLine) return;

  if (backgroundSyncTimer !== null) {
    window.clearTimeout(backgroundSyncTimer);
  }

  backgroundSyncTimer = window.setTimeout(() => {
    backgroundSyncTimer = null;
    void (async () => {
      try {
        const user = await getCurrentCloudUser();
        if (user) {
          await syncAllWithSupabase(user.id);
        }
      } catch {
        // Giữ Local-First yên tĩnh nếu mạng yếu
      }
    })();
  }, 2500);
}

export async function downloadStudyFileFromSupabase(
  storagePath: string,
  documentId: string,
  fileName: string,
  fallbackMimeType = 'application/pdf'
): Promise<{ buffer: ArrayBuffer; mimeType: string } | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client.storage
    .from('study-pdfs')
    .download(storagePath);
  if (error || !data) return null;
  const buffer = await data.arrayBuffer();
  const mimeType = data.type || fallbackMimeType;
  await db.pdfBlobs.put({
    id: documentId,
    documentId,
    fileName,
    mimeType,
    data: buffer,
    updatedAt: Date.now(),
  });
  return { buffer, mimeType };
}

export async function downloadPdfBlobFromSupabase(
  storagePath: string,
  documentId: string,
  fileName: string
): Promise<ArrayBuffer | null> {
  const res = await downloadStudyFileFromSupabase(
    storagePath,
    documentId,
    fileName,
    'application/pdf'
  );
  return res?.buffer ?? null;
}

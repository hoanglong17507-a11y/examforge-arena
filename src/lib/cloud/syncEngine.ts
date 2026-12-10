import type { User } from '@supabase/supabase-js';
import { db, ensureUserStats } from '@/lib/db/dexie';
import { getSupabaseClient } from '@/lib/cloud/supabaseClient';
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

/**
 * Đồng bộ 2 chiều Local-First (IndexedDB <-> Supabase) theo chiến lược Latest `updated_at` wins.
 * Không bao giờ đọc hoặc gửi API Key AI từ localStorage.
 */
export async function syncAllWithSupabase(userId: string): Promise<{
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
    localAttempts,
    localSessions,
    localStats,
    localPdfBlobs,
  ] = await Promise.all([
    db.documents.toArray(),
    db.topics.toArray(),
    db.questions.toArray(),
    db.mistakes.toArray(),
    db.attempts.toArray(),
    db.studySessions.toArray(),
    db.userStats.get('singleton'),
    db.pdfBlobs.toArray(),
  ]);

  let pushedCount = 0;
  let pulledCount = 0;

  // 1. Sync PDF binaries (skip demo docs)
  for (const blob of localPdfBlobs) {
    const storagePath = `${userId}/${blob.documentId}.pdf`;
    const docMatch = localDocs.find((d) => d.id === blob.documentId);
    if (docMatch && !docMatch.storagePath) {
      const { error: uploadErr } = await client.storage
        .from('study-pdfs')
        .upload(storagePath, blob.data, {
          contentType: 'application/pdf',
          upsert: true,
        });
      if (!uploadErr) {
        docMatch.storagePath = storagePath;
        docMatch.updatedAt = Date.now();
        await db.documents.update(docMatch.id, {
          storagePath,
          updatedAt: docMatch.updatedAt,
        });
      }
    }
  }

  // 2. Sync subjects (documents + topics)
  const { data: remoteSubjects, error: subjErr } = await client
    .from('subjects')
    .select('id, kind, document_id, title, payload, updated_at')
    .eq('user_id', userId);
  if (subjErr) throw new Error(subjErr.message);

  const remoteSubjectMap = new Map(
    (remoteSubjects ?? []).map((r) => [r.id as string, r])
  );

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

  for (const r of remoteSubjects ?? []) {
    const remoteTs = Number(r.updated_at);
    if (r.kind === 'document') {
      const localDoc = localDocs.find((d) => d.id === r.id);
      const localTs = localDoc ? (localDoc.updatedAt ?? localDoc.createdAt) : 0;
      if (!localDoc || remoteTs > localTs) {
        docsToPut.push(r.payload as DocumentRecord);
      }
    } else if (r.kind === 'topic') {
      const localTopic = localTopics.find((t) => t.id === r.id);
      const localTs = localTopic ? (localTopic.updatedAt ?? 0) : 0;
      if (!localTopic || remoteTs > localTs) {
        topicsToPut.push(r.payload as TopicRecord);
      }
    }
  }

  if (subjectUpserts.length > 0) {
    const { error } = await client.from('subjects').upsert(subjectUpserts);
    if (error) throw new Error(error.message);
    pushedCount += subjectUpserts.length;
  }
  if (docsToPut.length > 0) {
    await db.documents.bulkPut(docsToPut);
    pulledCount += docsToPut.length;
  }
  if (topicsToPut.length > 0) {
    await db.topics.bulkPut(topicsToPut);
    pulledCount += topicsToPut.length;
  }

  // 3. Sync questions (bao gồm các câu demo được sửa tay hoặc câu tự nạp)
  const { data: remoteQuestions, error: qErr } = await client
    .from('questions')
    .select('id, payload, updated_at')
    .eq('user_id', userId);
  if (qErr) throw new Error(qErr.message);

  const remoteQMap = new Map(
    (remoteQuestions ?? []).map((q) => [q.id as string, q])
  );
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

  for (const r of remoteQuestions ?? []) {
    const local = localQuestions.find((q) => q.id === r.id);
    if (!local || Number(r.updated_at) > local.updatedAt) {
      qToPut.push(r.payload as QuestionRecord);
    }
  }

  if (qUpserts.length > 0) {
    const { error } = await client.from('questions').upsert(qUpserts);
    if (error) throw new Error(error.message);
    pushedCount += qUpserts.length;
  }
  if (qToPut.length > 0) {
    await db.questions.bulkPut(qToPut);
    pulledCount += qToPut.length;
  }

  // 4. Sync review_progress (mistakes, attempts, study_sessions, user_stats)
  const { data: remoteProgress, error: progErr } = await client
    .from('review_progress')
    .select('id, kind, payload, updated_at')
    .eq('user_id', userId);
  if (progErr) throw new Error(progErr.message);

  const remoteProgMap = new Map(
    (remoteProgress ?? []).map((p) => [p.id as string, p])
  );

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

  for (const att of localAttempts.slice(-150)) {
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

  for (const sess of localSessions.slice(-60)) {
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

  for (const r of remoteProgress ?? []) {
    const rTs = Number(r.updated_at);
    if (r.kind === 'mistake') {
      const local = localMistakes.find((m) => m.id === r.id);
      if (!local || rTs > (local.updatedAt ?? local.lastMistakeAt)) {
        mistakesToPut.push(r.payload as MistakeRecord);
      }
    } else if (r.kind === 'attempt') {
      if (!localAttempts.some((a) => a.id === r.id)) {
        attemptsToPut.push(r.payload as AttemptRecord);
      }
    } else if (r.kind === 'session') {
      const local = localSessions.find((s) => s.id === r.id);
      if (!local || rTs > (local.completedAt ?? local.startedAt)) {
        sessionsToPut.push(r.payload as StudySessionRecord);
      }
    } else if (r.kind === 'user_stats') {
      const remoteStats = r.payload as UserStatsRecord;
      if (
        !localStats ||
        rTs > (localStats.updatedAt ?? 0) ||
        remoteStats.totalXp > localStats.totalXp
      ) {
        statsToPut = {
          ...(localStats ?? remoteStats),
          ...remoteStats,
          totalXp: Math.max(localStats?.totalXp ?? 0, remoteStats.totalXp),
          bestCombo: Math.max(
            localStats?.bestCombo ?? 0,
            remoteStats.bestCombo
          ),
          bossesDefeated: Math.max(
            localStats?.bossesDefeated ?? 0,
            remoteStats.bossesDefeated
          ),
        };
      }
    }
  }

  if (progUpserts.length > 0) {
    const { error } = await client.from('review_progress').upsert(progUpserts);
    if (error) throw new Error(error.message);
    pushedCount += progUpserts.length;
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

export async function downloadPdfBlobFromSupabase(
  storagePath: string,
  documentId: string,
  fileName: string
): Promise<ArrayBuffer | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client.storage
    .from('study-pdfs')
    .download(storagePath);
  if (error || !data) return null;
  const buffer = await data.arrayBuffer();
  await db.pdfBlobs.put({
    id: documentId,
    documentId,
    fileName,
    mimeType: 'application/pdf',
    data: buffer,
    updatedAt: Date.now(),
  });
  return buffer;
}

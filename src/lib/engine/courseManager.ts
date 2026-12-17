import { db, ensureUserStats } from '@/lib/db/dexie';
import { scheduleBackgroundCloudSync } from '@/lib/cloud/syncEngine';
import { createId } from '@/lib/utils/id';
import type {
  CourseRecord,
  CustomFlashcardRecord,
  DocumentRecord,
  FlashcardReviewState,
  MistakeRecord,
  QuestionRecord,
  TopicRecord,
  UserStatsRecord,
} from '@/types/arena';

export const ALL_COURSES_ID = 'all';
export const UNASSIGNED_COURSE_ID = 'unassigned';

export const COURSE_COLOR_PRESETS = [
  '#2563EB', // Electric Blue
  '#10B981', // Mint Emerald
  '#F59E0B', // Sunny Amber
  '#F43F5E', // Coral Rose
  '#7C3AED', // Royal Violet
  '#0EA5E9', // Sky Cyan
] as const;

export function getActiveCourses(
  stats: Pick<UserStatsRecord, 'courses'> | undefined
): CourseRecord[] {
  const list = stats?.courses ?? [];
  return list
    .filter((c) => !c.deletedAt)
    .sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * Resolve activeCourseId safely: if the selected course no longer exists,
 * fall back to ALL_COURSES_ID instead of showing an empty screen.
 */
export function normalizeActiveCourseId(
  activeCourseId: string,
  courses: CourseRecord[]
): string {
  if (
    activeCourseId === ALL_COURSES_ID ||
    activeCourseId === UNASSIGNED_COURSE_ID
  ) {
    return activeCourseId;
  }
  return courses.some((c) => c.id === activeCourseId)
    ? activeCourseId
    : ALL_COURSES_ID;
}

export function documentMatchesCourse(
  doc: Pick<DocumentRecord, 'courseId'>,
  activeCourseId: string,
  activeCourseIdSet?: Set<string>
): boolean {
  if (activeCourseId === ALL_COURSES_ID) return true;
  const cid = doc.courseId?.trim();
  if (activeCourseId === UNASSIGNED_COURSE_ID) {
    if (!cid) return true;
    return activeCourseIdSet ? !activeCourseIdSet.has(cid) : false;
  }
  return cid === activeCourseId;
}

export function filterScopeByCourse<
  TDoc extends Pick<DocumentRecord, 'id' | 'courseId'>,
  TTopic extends Pick<TopicRecord, 'id' | 'documentId'>,
  TQuestion extends Pick<QuestionRecord, 'id' | 'documentId' | 'topicId'>,
  TMistake extends Pick<MistakeRecord, 'id' | 'documentId' | 'questionId'>,
>(params: {
  activeCourseId: string;
  courses: CourseRecord[];
  documents: TDoc[];
  topics: TTopic[];
  questions: TQuestion[];
  mistakes: TMistake[];
}): {
  documents: TDoc[];
  topics: TTopic[];
  questions: TQuestion[];
  mistakes: TMistake[];
  unassignedCount: number;
  isFiltered: boolean;
} {
  const { activeCourseId, courses, documents, topics, questions, mistakes } =
    params;

  const activeCourseSet = new Set(courses.map((c) => c.id));
  const unassignedCount = documents.filter(
    (d) => !d.courseId || !activeCourseSet.has(d.courseId)
  ).length;

  const normalized = normalizeActiveCourseId(activeCourseId, courses);
  if (normalized === ALL_COURSES_ID) {
    return {
      documents,
      topics,
      questions,
      mistakes,
      unassignedCount,
      isFiltered: false,
    };
  }

  const scopedDocs = documents.filter((d) =>
    documentMatchesCourse(d, normalized, activeCourseSet)
  );
  const docIdSet = new Set(scopedDocs.map((d) => d.id));
  const scopedTopics = topics.filter((t) => docIdSet.has(t.documentId));
  const topicIdSet = new Set(scopedTopics.map((t) => t.id));
  const scopedQuestions = questions.filter(
    (q) => docIdSet.has(q.documentId) || (q.topicId && topicIdSet.has(q.topicId))
  );
  const questionIdSet = new Set(scopedQuestions.map((q) => q.id));
  const scopedMistakes = mistakes.filter(
    (m) => docIdSet.has(m.documentId) || questionIdSet.has(m.questionId)
  );

  return {
    documents: scopedDocs,
    topics: scopedTopics,
    questions: scopedQuestions,
    mistakes: scopedMistakes,
    unassignedCount,
    isFiltered: true,
  };
}

/**
 * Resolve the effective exam date ISO string:
 * - Specific course selected -> that course's examDate
 * - 'all' selected -> nearest upcoming course examDate (today or later), or fallback global examDate
 */
export function resolveEffectiveExamDate(
  activeCourseId: string,
  courses: CourseRecord[],
  fallbackExamDate?: string,
  todayIso?: string
): string | undefined {
  if (
    activeCourseId !== ALL_COURSES_ID &&
    activeCourseId !== UNASSIGNED_COURSE_ID
  ) {
    const course = courses.find((c) => c.id === activeCourseId && !c.deletedAt);
    if (course) {
      return course.examDate;
    }
  }

  const datedCourses = courses
    .filter((c) => !c.deletedAt && Boolean(c.examDate))
    .map((c) => c.examDate as string)
    .sort();

  if (datedCourses.length > 0) {
    if (todayIso) {
      const upcoming = datedCourses.find((d) => d >= todayIso);
      if (upcoming) return upcoming;
    }
    return datedCourses[0];
  }

  return fallbackExamDate;
}

export function mergeCourseLists(
  localList: CourseRecord[] | undefined,
  remoteList: CourseRecord[] | undefined
): CourseRecord[] {
  const byId = new Map<string, CourseRecord>();
  for (const item of localList ?? []) {
    byId.set(item.id, item);
  }
  for (const item of remoteList ?? []) {
    const prev = byId.get(item.id);
    if (!prev || item.updatedAt > prev.updatedAt) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.createdAt - b.createdAt);
}

export function mergeCustomFlashcards(
  localList: CustomFlashcardRecord[] | undefined,
  remoteList: CustomFlashcardRecord[] | undefined
): CustomFlashcardRecord[] {
  const byId = new Map<string, CustomFlashcardRecord>();
  for (const item of localList ?? []) {
    byId.set(item.id, item);
  }
  for (const item of remoteList ?? []) {
    const prev = byId.get(item.id);
    if (!prev || item.updatedAt > prev.updatedAt) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.createdAt - b.createdAt);
}

export function mergeFlashcardReviews(
  localMap: Record<string, FlashcardReviewState> | undefined,
  remoteMap: Record<string, FlashcardReviewState> | undefined
): Record<string, FlashcardReviewState> {
  const merged: Record<string, FlashcardReviewState> = { ...(localMap ?? {}) };
  for (const [cardId, remoteReview] of Object.entries(remoteMap ?? {})) {
    const prev = merged[cardId];
    if (!prev || remoteReview.lastReviewedAt > prev.lastReviewedAt) {
      merged[cardId] = remoteReview;
    }
  }
  return merged;
}

export async function createCourse(input: {
  name: string;
  color?: string;
  examDate?: string;
}): Promise<CourseRecord> {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error('Tên môn học không được để trống.');
  }
  const now = Date.now();
  const stats = await ensureUserStats();
  const nextCourse: CourseRecord = {
    id: createId('course'),
    name: trimmedName,
    color:
      input.color ??
      COURSE_COLOR_PRESETS[
        getActiveCourses(stats).length % COURSE_COLOR_PRESETS.length
      ],
    examDate: input.examDate?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
  };

  await db.userStats
    .where('id')
    .equals('singleton')
    .modify((s) => {
      const existing = s.courses ?? [];
      s.courses = [...existing, nextCourse];
      s.updatedAt = now;
    });

  scheduleBackgroundCloudSync();
  return nextCourse;
}

export async function updateCourse(
  courseId: string,
  patch: Partial<Pick<CourseRecord, 'name' | 'color' | 'examDate'>>
): Promise<void> {
  const now = Date.now();
  await ensureUserStats();
  await db.userStats
    .where('id')
    .equals('singleton')
    .modify((s) => {
      const list = s.courses ?? [];
      s.courses = list.map((c) => {
        if (c.id !== courseId) return c;
        return {
          ...c,
          name: patch.name !== undefined ? patch.name.trim() || c.name : c.name,
          color: patch.color !== undefined ? patch.color : c.color,
          examDate:
            patch.examDate !== undefined
              ? patch.examDate.trim() || undefined
              : c.examDate,
          updatedAt: now,
        };
      });
      s.updatedAt = now;
    });
  scheduleBackgroundCloudSync();
}

/**
 * Soft-delete course record and safely detach all documents back to unassigned
 * (preserving 100% of documents, topics, questions, and mistakes).
 */
export async function deleteCourse(courseId: string): Promise<void> {
  const now = Date.now();
  await ensureUserStats();
  await db.transaction('rw', [db.userStats, db.documents], async () => {
    await db.userStats
      .where('id')
      .equals('singleton')
      .modify((s) => {
        const list = s.courses ?? [];
        s.courses = list.map((c) =>
          c.id === courseId ? { ...c, deletedAt: now, updatedAt: now } : c
        );
        s.updatedAt = now;
      });

    const affectedDocs = await db.documents
      .filter((d) => d.courseId === courseId)
      .toArray();
    if (affectedDocs.length > 0) {
      await db.documents.bulkPut(
        affectedDocs.map((d) => ({
          ...d,
          courseId: undefined,
          updatedAt: now,
        }))
      );
    }
  });
  scheduleBackgroundCloudSync();
}

export async function assignDocumentToCourse(
  documentId: string,
  courseId: string | null
): Promise<void> {
  const now = Date.now();
  await db.documents.update(documentId, {
    courseId: courseId || undefined,
    updatedAt: now,
  });
  scheduleBackgroundCloudSync();
}

export async function bulkAssignDocumentsToCourse(
  documentIds: string[],
  courseId: string | null
): Promise<void> {
  if (documentIds.length === 0) return;
  const now = Date.now();
  const docs = await db.documents.where('id').anyOf(documentIds).toArray();
  if (docs.length === 0) return;
  await db.documents.bulkPut(
    docs.map((doc) => ({
      ...doc,
      courseId: courseId || undefined,
      updatedAt: now,
    }))
  );
  scheduleBackgroundCloudSync();
}

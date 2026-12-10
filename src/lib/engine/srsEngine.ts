import { db, ensureUserStats } from '@/lib/db/dexie';
import type {
  AttemptRecord,
  MistakeRecord,
  QuestionRecord,
  TopicRecord,
} from '@/types/arena';

export interface SrsRescueItem {
  question: QuestionRecord;
  urgencyScore: number;
  reason: string;
}

/**
 * Bộ lập lịch Ôn Gấp & Lặp lại ngắt quãng (SRS):
 * Ưu tiên cao nhất cho:
 * 1. Câu từng sai chưa được xóa sổ và đã quá hạn nextReviewAt
 * 2. Câu sai nhiều lần (wrongCount cao)
 * 3. Câu trả lời đúng nhưng phản xạ quá chậm (> 18 giây)
 * 4. Chương thuộc nhóm Bẫy dễ sai / Hay ra thi
 */
export function buildSrsRescueQueue(
  questions: QuestionRecord[],
  attempts: AttemptRecord[],
  mistakes: MistakeRecord[],
  topics: TopicRecord[],
  limit = 12
): SrsRescueItem[] {
  const now = Date.now();
  const baseQuestions = questions.filter((q) => !q.parentQuestionId);
  const mistakeByQ = new Map(mistakes.map((m) => [m.questionId, m]));
  const topicById = new Map(topics.map((t) => [t.id, t]));

  const latestAttemptByQ = new Map<string, AttemptRecord>();
  for (const att of attempts) {
    const prev = latestAttemptByQ.get(att.questionId);
    if (!prev || att.createdAt > prev.createdAt) {
      latestAttemptByQ.set(att.questionId, att);
    }
  }

  const scored: SrsRescueItem[] = baseQuestions.map((q) => {
    let urgency = 0;
    const reasons: string[] = [];

    const m = mistakeByQ.get(q.id);
    const lastAtt = latestAttemptByQ.get(q.id);
    const topic = topicById.get(q.topicId);

    if (m && m.status !== 'cleared') {
      urgency += 50 + m.wrongCount * 20;
      reasons.push(`Sai ${m.wrongCount} lần`);
      if (m.nextReviewAt <= now) {
        urgency += 30;
        reasons.push('Đến hạn SRS');
      }
    }

    if (lastAtt) {
      if (!lastAtt.isCorrect) {
        urgency += 25;
      } else if (lastAtt.timeSpentMs > 18000) {
        urgency += 22;
        reasons.push(
          `Phản xạ chậm (${(lastAtt.timeSpentMs / 1000).toFixed(1)}s)`
        );
      }
    } else {
      urgency += 10;
      reasons.push('Chưa luyện');
    }

    if (topic?.priorityTag === 'trap_heavy') urgency += 12;
    else if (topic?.priorityTag === 'high_yield') urgency += 8;

    if (q.difficulty === 3) urgency += 6;

    return {
      question: q,
      urgencyScore: urgency,
      reason: reasons.join(' · ') || 'Ôn tập củng cố',
    };
  });

  return scored
    .sort((a, b) => b.urgencyScore - a.urgencyScore)
    .slice(0, limit);
}

export async function setExamDateInStats(examDateIso: string): Promise<void> {
  await ensureUserStats();
  await db.userStats.update('singleton', {
    examDate: examDateIso || undefined,
    updatedAt: Date.now(),
  });
}

export function getDaysUntilExam(examDateIso?: string): number | null {
  if (!examDateIso) return null;
  const target = new Date(`${examDateIso}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const diffMs = target.getTime() - todayMidnight.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

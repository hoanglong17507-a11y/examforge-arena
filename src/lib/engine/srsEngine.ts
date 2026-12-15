import { db, ensureUserStats } from '@/lib/db/dexie';
import { scheduleBackgroundCloudSync } from '@/lib/cloud/syncEngine';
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
  scheduleBackgroundCloudSync();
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

export const MASCOT_SLEEP_THRESHOLD_MS = 48 * 60 * 60 * 1000;

export interface MascotEvolution {
  tier: 1 | 2 | 3 | 4;
  name: string;
  subtitle: string;
  badgeBg: string;
  badgeText: string;
  accentColor: string;
  cheerLine: string;
}

export function getMascotEvolution(readiness: number): MascotEvolution {
  if (readiness >= 85) {
    return {
      tier: 4,
      name: 'Trùm Cuối A+',
      subtitle: '85%–100% · Vương miện học thuật',
      badgeBg: 'bg-[#FEF3C7]',
      badgeText: 'text-[#92400E]',
      accentColor: '#F59E0B',
      cheerLine:
        'Phong độ đỉnh cao — sẵn sàng càn quét mọi bẫy đề thi cuối kì!',
    };
  }
  if (readiness >= 55) {
    return {
      tier: 3,
      name: 'Pháp Sư Qua Môn',
      subtitle: '55%–84% · Hào quang công thức',
      badgeBg: 'bg-[#EDE9FE]',
      badgeText: 'text-[#5B21B6]',
      accentColor: '#7C3AED',
      cheerLine:
        'Nền tảng vững rồi! Chốt thêm vài câu Mức 3 là auto qua môn đẹp.',
    };
  }
  if (readiness >= 25) {
    return {
      tier: 2,
      name: 'Thợ Săn Bẫy',
      subtitle: '25%–54% · Băng đô tập trung',
      badgeBg: 'bg-[#DBEAFE]',
      badgeText: 'text-[#1D4ED8]',
      accentColor: '#2563EB',
      cheerLine:
        'Đang vào guồng rồi! Giữ chuỗi Combo và săn nốt các chương yếu nhé.',
    };
  }
  return {
    tier: 1,
    name: 'Tân Binh Ngơ Ngác',
    subtitle: '0%–24% · Đang khởi động',
    badgeBg: 'bg-[#ECFDF5]',
    badgeText: 'text-[#065F46]',
    accentColor: '#10B981',
    cheerLine:
      'Làm ngay 1 ván 60 Giây Cấp Tốc để đánh thức trí nhớ công thức nào!',
  };
}

export function isMascotSleepy(
  lastStudyAt: number | undefined,
  nowMs: number
): boolean {
  if (!lastStudyAt || !Number.isFinite(lastStudyAt)) return false;
  return nowMs - lastStudyAt > MASCOT_SLEEP_THRESHOLD_MS;
}

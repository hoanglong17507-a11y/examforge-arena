import { db, ensureUserStats } from '@/lib/db/dexie';
import { scheduleBackgroundCloudSync } from '@/lib/cloud/syncEngine';
import { recordAttemptAndUpdateStats } from '@/lib/engine/masteryCalculator';
import {
  awardSessionCompletionBond,
  getEffectiveSpendableXp,
} from '@/lib/engine/petEconomy';
import { computePetAndCollectionBonus } from '@/lib/engine/petDepth';
import { evaluateAnswer } from '@/lib/math/answerEvaluator';
import { createId } from '@/lib/utils/id';
import type {
  OptionId,
  QuestionRecord,
  StudySessionRecord,
} from '@/types/arena';

export interface MockExamPreset {
  id: string;
  label: string;
  questionCount: number;
  minutes: number;
}

export const MOCK_EXAM_PRESETS: MockExamPreset[] = [
  { id: 'quick', label: '15 câu · 20 phút', questionCount: 15, minutes: 20 },
  { id: 'standard', label: '30 câu · 45 phút', questionCount: 30, minutes: 45 },
  { id: 'full', label: '40 câu · 60 phút', questionCount: 40, minutes: 60 },
];

export interface MockExamUserAnswer {
  selectedOptionIds: OptionId[];
  shortAnswerText: string;
}

export interface VietnameseGpaResult {
  letter: 'A+' | 'A' | 'B+' | 'B' | 'C+' | 'C' | 'D+' | 'D' | 'F';
  comment: string;
  badgeClass: string;
  isHonors: boolean; // >= B+ (8.0) triggers VictoryPetShowcase
}

export interface GradedMockItem {
  question: QuestionRecord;
  userAnswer: MockExamUserAnswer;
  isCorrect: boolean;
  wasUnanswered: boolean;
  reason: string;
}

export interface MockExamGradeReport {
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  scoreOutOf10: number;
  gpa: VietnameseGpaResult;
  items: GradedMockItem[];
  wrongItems: GradedMockItem[];
}

export function calculateVietnameseGpaGrade(
  scoreOutOf10: number
): VietnameseGpaResult {
  if (scoreOutOf10 >= 9.0) {
    return {
      letter: 'A+',
      comment: 'Xuất sắc! Phong độ A+ sẵn sàng càn quét đề thi cuối kì.',
      badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#18181B]',
      isHonors: true,
    };
  }
  if (scoreOutOf10 >= 8.5) {
    return {
      letter: 'A',
      comment: 'Rất vững vàng! Kiểm soát tốt cả câu bẫy lẫn tốc độ phòng thi.',
      badgeClass: 'bg-[#D1FAE5] text-[#065F46] border-[#18181B]',
      isHonors: true,
    };
  }
  if (scoreOutOf10 >= 8.0) {
    return {
      letter: 'B+',
      comment: 'Đạt ngưỡng B+! Rà nốt vài câu sai là tự tin nhắm A/A+.',
      badgeClass: 'bg-[#DBEAFE] text-[#1D4ED8] border-[#18181B]',
      isHonors: true,
    };
  }
  if (scoreOutOf10 >= 7.0) {
    return {
      letter: 'B',
      comment: 'Khá ổn định. Nên phục thù các câu sai để bứt lên nhóm A.',
      badgeClass: 'bg-[#EFF6FF] text-[#1E40AF] border-[#18181B]',
      isHonors: false,
    };
  }
  if (scoreOutOf10 >= 6.5) {
    return {
      letter: 'C+',
      comment: 'Nền tảng khá, nhưng vẫn còn dính một số bẫy dấu / điều kiện biên.',
      badgeClass: 'bg-[#F3E8FF] text-[#6B21A8] border-[#18181B]',
      isHonors: false,
    };
  }
  if (scoreOutOf10 >= 5.5) {
    return {
      letter: 'C',
      comment: 'Vừa đủ an toàn. Cần cày thêm Flashcard công thức và Kho Lỗi Sai.',
      badgeClass: 'bg-[#FEF9C3] text-[#854D0E] border-[#18181B]',
      isHonors: false,
    };
  }
  if (scoreOutOf10 >= 5.0) {
    return {
      letter: 'D+',
      comment: 'Mấp mé qua môn — ưu tiên ôn lại ngay các câu vừa làm sai.',
      badgeClass: 'bg-[#FFEDD5] text-[#9A3412] border-[#18181B]',
      isHonors: false,
    };
  }
  if (scoreOutOf10 >= 4.0) {
    return {
      letter: 'D',
      comment: 'Rất sát ngưỡng trượt! Bấm Phục thù ngay để vá lỗ hổng kiến thức.',
      badgeClass: 'bg-[#FFE4E6] text-[#9F1239] border-[#18181B]',
      isHonors: false,
    };
  }
  return {
    letter: 'F',
    comment: 'Cảnh báo đỏ: Hãy quay lại Flashcard ôn bản chất trước khi thi lại!',
    badgeClass: 'bg-[#F43F5E] text-white border-[#18181B]',
    isHonors: false,
  };
}

export function isMockQuestionAnswered(
  question: QuestionRecord,
  answer: MockExamUserAnswer | undefined
): boolean {
  if (!answer) return false;
  if (question.type === 'short_answer') {
    return answer.shortAnswerText.trim().length > 0;
  }
  return answer.selectedOptionIds.length > 0;
}

export function gradeMockExamSubmission(
  questions: QuestionRecord[],
  answersMap: Record<string, MockExamUserAnswer>
): MockExamGradeReport {
  const items: GradedMockItem[] = questions.map((question) => {
    const userAnswer: MockExamUserAnswer = answersMap[question.id] ?? {
      selectedOptionIds: [],
      shortAnswerText: '',
    };
    const answered = isMockQuestionAnswered(question, userAnswer);
    if (!answered) {
      return {
        question,
        userAnswer,
        isCorrect: false,
        wasUnanswered: true,
        reason: 'Chưa chọn hoặc chưa điền đáp án.',
      };
    }

    const res = evaluateAnswer(question, userAnswer);
    return {
      question,
      userAnswer,
      isCorrect: res.isCorrect,
      wasUnanswered: false,
      reason: res.reason,
    };
  });

  const totalQuestions = questions.length;
  const correctCount = items.filter((i) => i.isCorrect).length;
  const unansweredCount = items.filter((i) => i.wasUnanswered).length;
  const wrongCount = totalQuestions - correctCount;
  const scoreOutOf10 =
    totalQuestions > 0
      ? Math.round((correctCount / totalQuestions) * 100) / 10
      : 0;

  return {
    totalQuestions,
    correctCount,
    wrongCount,
    unansweredCount,
    scoreOutOf10,
    gpa: calculateVietnameseGpaGrade(scoreOutOf10),
    items,
    wrongItems: items.filter((i) => !i.isCorrect),
  };
}

export async function persistMockExamResult(params: {
  report: MockExamGradeReport;
  topicIds: string[];
  courseId?: string;
  durationMs: number;
  startedAt: number;
}): Promise<{
  sessionId: string;
  totalXpEarned: number;
  totalPetBonusXp: number;
  totalBondEarned: number;
  bondLeveledUpTo: string | null;
}> {
  const { report, topicIds, courseId, durationMs, startedAt } = params;
  const sessionId = createId('mock');
  const avgQuestionMs = Math.max(
    1500,
    Math.round(durationMs / Math.max(1, report.totalQuestions))
  );

  let totalXpEarned = 0;
  let totalPetBonusXp = 0;
  let totalBondEarned = 0;
  let bondLeveledUpTo: string | null = null;
  let totalPoints = 0;

  for (const item of report.items) {
    const res = await recordAttemptAndUpdateStats({
      sessionId,
      question: item.question,
      mode: 'mock_exam',
      submittedOptionIds:
        item.question.type === 'short_answer'
          ? undefined
          : item.userAnswer.selectedOptionIds,
      submittedText:
        item.question.type === 'short_answer'
          ? item.userAnswer.shortAnswerText
          : undefined,
      isCorrect: item.isCorrect,
      timeSpentMs: avgQuestionMs,
      comboAfterAnswer: item.isCorrect ? 1 : 0,
      powerUpsUsed: [],
    });
    totalXpEarned += res.xpEarned;
    totalPetBonusXp += res.bonusXpFromPet;
    totalBondEarned += res.bondDelta;
    if (res.bondLeveledUpTo) bondLeveledUpTo = res.bondLeveledUpTo;
    totalPoints += res.pointsEarned;
  }

  // Honors bonus >= B+ (8.0) boosted by equipped Pet & Collection Bonus
  let finalHonorsBonusXp = 0;
  if (report.gpa.isHonors) {
    await ensureUserStats();
    const now = Date.now();
    await db.transaction('rw', db.userStats, async () => {
      const stats = await db.userStats.get('singleton');
      if (!stats) return;
      const petBonus = computePetAndCollectionBonus(stats, {
        activity: 'mock_honors',
        mode: 'mock_exam',
      });
      const { finalXp, bonusXp } = petBonus.apply(120);
      finalHonorsBonusXp = finalXp;
      totalPetBonusXp += bonusXp;
      await db.userStats.update('singleton', {
        totalXp: stats.totalXp + finalXp,
        spendableXp: getEffectiveSpendableXp(stats) + finalXp,
        updatedAt: now,
      });
    });
    totalXpEarned += finalHonorsBonusXp;
  }

  const sessionBond = await awardSessionCompletionBond(10);
  totalBondEarned += sessionBond.bondDelta;
  if (sessionBond.nextTierLabel) {
    bondLeveledUpTo = sessionBond.nextTierLabel;
  }

  const sessionRecord: StudySessionRecord = {
    id: sessionId,
    mode: 'mock_exam',
    topicIds,
    totalQuestions: report.totalQuestions,
    correctCount: report.correctCount,
    maxCombo: report.correctCount,
    score: totalPoints + finalHonorsBonusXp,
    scoreOutOf10: report.scoreOutOf10,
    letterGrade: report.gpa.letter,
    courseId: courseId || undefined,
    durationMs: Math.max(1000, durationMs),
    startedAt,
    completedAt: Date.now(),
  };

  await db.studySessions.put(sessionRecord);
  scheduleBackgroundCloudSync();

  return {
    sessionId,
    totalXpEarned,
    totalPetBonusXp,
    totalBondEarned,
    bondLeveledUpTo,
  };
}

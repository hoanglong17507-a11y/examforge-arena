import type { ArenaMode, DifficultyTier, QuestionType } from '@/types/arena';

export type ArenaPaceMode = 'exam_pressure' | 'deep_reflection';

export interface ArenaLaunchConfig {
  mode: ArenaMode;
  pace: ArenaPaceMode;
  secondsPerQuestion: number;
  topicIds: string[];
  difficulties: DifficultyTier[];
  questionTypes: QuestionType[];
  feynmanOnly: boolean;
  questionsPerChapter?: number | 'all'; // Số câu/chương cho Standard Arena (mặc định 10)
  questionIds?: string[]; // Dùng cho Redemption Round hoặc custom drill
  createdAt: number;
}

const LAUNCH_CONFIG_KEY = 'examforge_arena_launch_config';

export function saveArenaLaunchConfig(config: ArenaLaunchConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(LAUNCH_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage issues
  }
}

export function loadArenaLaunchConfig(): ArenaLaunchConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(LAUNCH_CONFIG_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ArenaLaunchConfig;
  } catch {
    return null;
  }
}

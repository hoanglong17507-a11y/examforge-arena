export type DocumentFileType = 'pdf' | 'image' | 'markdown' | 'text' | 'demo';
export type DocumentStatus = 'processing' | 'ready' | 'error';

export interface DocumentChunkRange {
  startPage: number;
  endPage: number;
  completed: boolean;
}

export type DocumentCloudFileStatus =
  | 'local'
  | 'uploading'
  | 'synced'
  | 'too_large'
  | 'error';

export interface DocumentRecord {
  id: string;
  title: string;
  fileName: string;
  fileType: DocumentFileType;
  mimeType?: string;
  fileSizeBytes: number;
  pageCount: number;
  status: DocumentStatus;
  processedChunks: number;
  totalChunks: number;
  summary: string;
  courseId?: string;
  storagePath?: string;
  cloudFileStatus?: DocumentCloudFileStatus;
  chunkRanges?: DocumentChunkRange[];
  updatedAt?: number;
  createdAt: number;
}

export interface PdfBlobRecord {
  id: string;
  documentId: string;
  fileName: string;
  mimeType: string;
  data: ArrayBuffer;
  updatedAt: number;
}

export type TopicPriorityTag = 'core' | 'high_yield' | 'trap_heavy';

export interface TopicRecord {
  id: string;
  documentId: string;
  title: string;
  orderIndex: number;
  priorityTag: TopicPriorityTag;
  keyFormulasLatex: string[];
  summary: string;
  masteryScore: number; // 0..100
  totalAttempts: number;
  avgResponseMs: number;
  updatedAt?: number;
}

export type QuestionType =
  | 'single_choice'
  | 'multi_choice'
  | 'short_answer'
  | 'spot_the_error';

export type DifficultyTier = 1 | 2 | 3; // 1: Bản chất, 2: Giải nhanh, 3: Bẫy đề thi cuối kì
export type OptionId = 'A' | 'B' | 'C' | 'D';

export type ConceptStage =
  | 'origin' // 1. Gốc rễ & Ý nghĩa
  | 'formula' // 2. Công thức Cốt lõi
  | 'intuition' // 3. Trực giác Biến thiên (Feynman)
  | 'boundary' // 4. Điều kiện & Giới hạn
  | 'trap' // 5. Bẫy Tự luận Kinh điển
  | 'application'; // 6. Vận dụng Bản chất (tính toán có chiều sâu)

export interface QuestionOption {
  id: OptionId;
  contentLatex: string;
  trapDiagnosis: string;
}

export interface ShortAnswerSpec {
  numericValue?: number;
  tolerance?: number;
  unit?: string;
  acceptedTexts: string[];
}

export interface QuestionRecord {
  id: string;
  documentId: string;
  topicId: string;
  type: QuestionType;
  difficulty: DifficultyTier;
  isFeynmanCheck: boolean;
  trapCategory: string;
  stemLatex: string;
  intuitionHintLatex: string;
  options: QuestionOption[];
  correctOptionIds: OptionId[];
  shortAnswerSpec?: ShortAnswerSpec;
  stepByStepSolutionLatex: string;
  socraticPrompts: string[];
  sourcePage?: number;
  sourceSection?: string;
  conceptStage?: ConceptStage;
  conceptTakeawayLatex?: string;
  manuallyEdited?: boolean;
  parentQuestionId?: string;
  updatedAt: number;
}

export type ArenaMode =
  | 'standard'
  | 'sudden_death'
  | 'blitz'
  | 'boss'
  | 'redemption'
  | 'mock_exam';
export type PowerUpType = 'fifty_fifty' | 'hint' | 'freeze' | 'double';

export interface AttemptRecord {
  id: string;
  sessionId: string;
  questionId: string;
  topicId: string;
  mode: ArenaMode;
  submittedOptionIds?: OptionId[];
  submittedText?: string;
  isCorrect: boolean;
  timeSpentMs: number;
  comboAtAttempt: number;
  powerUpsUsed: PowerUpType[];
  pointsEarned: number;
  createdAt: number;
}

export type MistakeStatus = 'active' | 'reviewing' | 'cleared';

export interface MistakeRecord {
  id: string;
  questionId: string;
  topicId: string;
  documentId: string;
  wrongCount: number;
  consecutiveCorrectToClear: number;
  status: MistakeStatus;
  lastWrongOptionIds?: OptionId[];
  lastWrongText?: string;
  avgResponseMs?: number;
  nextReviewAt: number;
  lastMistakeAt: number;
  updatedAt?: number;
}

export interface StudySessionRecord {
  id: string;
  mode: ArenaMode;
  topicIds: string[];
  totalQuestions: number;
  correctCount: number;
  maxCombo: number;
  score: number;
  scoreOutOf10?: number;
  letterGrade?: string;
  courseId?: string;
  bossDefeated?: boolean;
  durationMs: number;
  startedAt: number;
  completedAt?: number;
}

export interface CourseRecord {
  id: string;
  name: string;
  color: string;
  examDate?: string; // YYYY-MM-DD
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export type FlashcardRating = 'forgot' | 'fuzzy' | 'known';

export interface FlashcardReviewState {
  cardId: string;
  rating: FlashcardRating;
  intervalDays: number;
  reps: number;
  nextReviewAt: number;
  lastReviewedAt: number;
  lastXpDate?: string; // YYYY-MM-DD anti-farm daily cap
}

export interface CustomFlashcardRecord {
  id: string;
  courseId?: string;
  topicId: string;
  documentId?: string;
  frontLatex: string;
  backLatex: string;
  tag?: string;
  source: 'manual' | 'ai';
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export type PetRole =
  | 'speed'
  | 'essence'
  | 'resilience'
  | 'boss_slayer'
  | 'all_rounder';

export interface PetBondRecord {
  points: number;
  sessionsTogether: number;
  lastPatDate?: string; // YYYY-MM-DD
  updatedAt: number;
}

export interface UserStatsRecord {
  id: 'singleton';
  totalXp: number;
  spendableXp?: number;
  ownedPetIds?: string[];
  equippedPetId?: string | null;
  petBonds?: Record<string, PetBondRecord>;
  bestCombo: number;
  bossesDefeated: number;
  currentDailyStreak: number;
  lastStudyDate: string; // YYYY-MM-DD
  pomodorosCompleted: number;
  examDate?: string; // YYYY-MM-DD
  blitzHighScore?: number;
  lastStudyAt?: number;
  courses?: CourseRecord[];
  flashcardReviews?: Record<string, FlashcardReviewState>;
  customFlashcards?: CustomFlashcardRecord[];
  updatedAt?: number;
}

export type AiProviderKind = 'gemini_native' | 'openai_compatible';

export interface AiProviderProfile {
  id: string;
  label: string;
  kind: AiProviderKind;
  apiKey: string;
  baseUrl?: string;
  model: string;
  highDifficultyModel?: string;
  supportsVision?: boolean;
}

export interface AiProviderStore {
  activeProfileId: string;
  profiles: AiProviderProfile[];
}

export interface ArenaBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  documents: DocumentRecord[];
  topics: TopicRecord[];
  questions: QuestionRecord[];
  attempts: AttemptRecord[];
  mistakes: MistakeRecord[];
  studySessions: StudySessionRecord[];
  userStats: UserStatsRecord[];
}

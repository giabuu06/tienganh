export type LearningContext = 'ielts' | 'communication' | 'thptqg';

export type PartOfSpeech =
  | 'noun'
  | 'verb'
  | 'adj'
  | 'adv'
  | 'phrase'
  | 'prep'
  | 'conj'
  | 'other';

export type SRSPhase = 'new' | 'short_term' | 'long_term';

/** 1 = Quên (Again), 2 = Khó (Hard), 3 = Tốt (Good), 4 = Dễ (Easy) */
export type Rating = 1 | 2 | 3 | 4;

export type MasteryLevel = 1 | 2 | 3 | 4 | 5;

export interface ClozeItem {
  id: string;
  sentence: string; // Use ___ for the blank
  answer: string; // Exact inflected form expected in blank
  hint?: string;
}

export interface MnemonicInfo {
  roots: string; // Prefix / Root / Suffix breakdown
  story: string; // Visual / humorous hook in Vietnamese
}

export interface SRSState {
  phase: SRSPhase;
  stepIndex: number; // 0..3 for short_term: 10m, 1h, 4h, 1d
  stability: number; // FSRS S in days
  difficulty: number; // FSRS D in [1, 10]
  reps: number;
  lapses: number;
  lastReviewedAt: number; // Unix ms
  nextReviewAt: number; // Unix ms (already sleep-adjusted)
  wasSleepShifted?: boolean;
}

export interface VocabCard {
  id: string;
  deckId: string;
  word: string;
  ipaUS: string;
  ipaUK: string;
  pos: PartOfSpeech;
  meaningVi: string;
  definitionEn: string;
  context: LearningContext;
  collocations: string[];
  exampleEn: string;
  exampleVi: string;
  mnemonic: MnemonicInfo;
  synonyms: string[];
  confusables: string[];
  clozeSentences: ClozeItem[];
  tags: string[];
  srs: SRSState;
  masteryLevel: MasteryLevel;
  createdAt: number;
  updatedAt: number;
}

export interface Deck {
  id: string;
  name: string;
  description: string;
  context: LearningContext;
  color: string;
  createdAt: number;
  updatedAt: number;
}

export interface SleepConfig {
  enabled: boolean;
  sleepStartHour: number; // 0-23, default 23
  sleepEndHour: number; // 0-23, default 7
}

export interface AudioSettings {
  accent: 'en-US' | 'en-GB';
  rate: 0.75 | 1.0 | 1.25;
  sfxEnabled: boolean;
  aiTtsEnabled: boolean;
}

export interface NotificationSettings {
  enabled: boolean;
  fcmToken?: string;
  lastNotifiedAt?: number;
}

export interface AppSettings {
  geminiApiKey: string;
  theme: 'light' | 'dark';
  dailyGoal: number;
  reducedMotion: boolean;
  sleep: SleepConfig;
  audio: AudioSettings;
  notifications: NotificationSettings;
}

export interface Badge {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlockedAt?: number;
}

export interface UserProfile {
  xp: number;
  streakDays: number;
  streakFreezes: number;
  lastStudyDate: string | null; // YYYY-MM-DD local
  totalReviews: number;
  totalCorrect: number;
  totalRescued: number;
  bestCombo: number;
  chestsOpened: number;
  unlockedBadges: Record<string, number>; // badgeId -> timestamp
  dailyReviewCounts: Record<string, number>; // YYYY-MM-DD -> count
}

export type GameMode =
  | 'flashcard'
  | 'speed_match'
  | 'cloze'
  | 'dictation'
  | 'sentence';

export type SessionItem =
  | {
      id: string;
      kind: 'single';
      mode: Exclude<GameMode, 'speed_match'>;
      card: VocabCard;
    }
  | {
      id: string;
      kind: 'speed_match';
      cards: VocabCard[]; // Primary cards being reviewed
      distractors: VocabCard[]; // Extra cards from library if needed to reach >= 4 pairs
    };

export interface SessionCardOutcome {
  cardId: string;
  word: string;
  rating: Rating;
  prevLevel: MasteryLevel;
  nextLevel: MasteryLevel;
  xpEarned: number;
  mode: GameMode;
}

export interface ChestReward {
  id: string;
  type: 'xp_bonus' | 'streak_freeze' | 'title_boost';
  title: string;
  description: string;
  amount: number;
}

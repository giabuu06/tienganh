import type { MasteryLevel, Rating, SRSState } from '../types/vocab';

export interface MasteryMeta {
  level: MasteryLevel;
  title: string;
  gameName: string;
  description: string;
  badgeColor: string;
}

export const MASTERY_META: Record<MasteryLevel, MasteryMeta> = {
  1: {
    level: 1,
    title: 'Mới gặp',
    gameName: 'Smart Flashcard',
    description: 'Nhận diện mặt chữ, nghe phát âm & neo mẹo nhớ.',
    badgeColor: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
  },
  2: {
    level: 2,
    title: 'Quen mặt',
    gameName: 'Speed Match',
    description: 'Ghép cặp tốc độ cao, tăng phản xạ bỏ dịch thầm.',
    badgeColor: 'bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300',
  },
  3: {
    level: 3,
    title: 'Củng cố',
    gameName: 'Cloze Deletion',
    description: 'Điền khuyết trong câu mới, chia đúng dạng từ.',
    badgeColor: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300',
  },
  4: {
    level: 4,
    title: 'Khắc sâu',
    gameName: 'Dictation',
    description: 'Nghe audio + nghĩa Việt và gõ chính tả chính xác.',
    badgeColor: 'bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300',
  },
  5: {
    level: 5,
    title: 'Thành thạo',
    gameName: 'AI Story & Context',
    description: 'Đặt câu chủ động có AI chấm & đọc truyện ngắn.',
    badgeColor: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300',
  },
};

export function deriveMasteryLevel(srs: SRSState, lastRating?: Rating): MasteryLevel {
  if (lastRating === 1) return 1;
  if (srs.phase === 'new') return 1;
  if (srs.phase === 'short_term') {
    if (srs.stepIndex === 0) return 1; // 10m
    if (srs.stepIndex === 1 || srs.stepIndex === 2) return 2; // 1h, 4h
    return 3; // 1d
  }
  // Long-term FSRS
  if (srs.stability < 6) return 3;
  if (srs.stability < 21) return 4;
  return 5;
}

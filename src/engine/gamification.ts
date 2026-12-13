import type { Badge, ChestReward, Rating, UserProfile } from '../types/vocab';

export const BADGE_CATALOG: Omit<Badge, 'unlockedAt'>[] = [
  {
    id: 'first_spark',
    title: 'Tia Lửa Đầu Tiên',
    description: 'Hoàn thành lần ôn tập từ vựng đầu tiên.',
    icon: '⚡',
  },
  {
    id: 'combo_5',
    title: 'Chuỗi Phản Xạ 5x',
    description: 'Đạt chuỗi 5 câu trả lời đúng liên tiếp trong 1 phiên.',
    icon: '🔥',
  },
  {
    id: 'combo_10',
    title: 'Bậc Thầy Tập Trung',
    description: 'Đạt chuỗi 10 câu trả lời đúng liên tiếp.',
    icon: '💥',
  },
  {
    id: 'streak_3',
    title: 'Thói Quen 3 Ngày',
    description: 'Duy trì Streak học tập 3 ngày liên tiếp.',
    icon: '📅',
  },
  {
    id: 'streak_7',
    title: 'Chiến Binh Tuần Lễ',
    description: 'Duy trì Streak học tập 7 ngày liên tiếp.',
    icon: '🏆',
  },
  {
    id: 'rescue_hero',
    title: 'Bác Sĩ Trí Nhớ',
    description: 'Cứu thành công ít nhất 5 từ có máu trí nhớ dưới 30%.',
    icon: '🩺',
  },
  {
    id: 'polyglot_100',
    title: 'Tích Lũy 100 Lượt Ôn',
    description: 'Chạm mốc 100 lượt Active Recall.',
    icon: '🧠',
  },
  {
    id: 'treasure_hunter',
    title: 'Thợ Săn Kho Báu',
    description: 'Mở 3 Rương Phần Thưởng sau các phiên ôn tập.',
    icon: '🎁',
  },
];

export function getLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function calculateReviewXp(rating: Rating, combo: number): number {
  const base = rating === 1 ? 4 : rating === 2 ? 10 : rating === 3 ? 15 : 20;
  if (rating === 1) return base;
  const comboMultiplier = Math.min(2.5, 1 + Math.floor(combo / 3) * 0.25);
  return Math.round(base * comboMultiplier);
}

export function updateStreakForToday(
  profile: UserProfile,
  todayStr: string = getLocalDateString()
): UserProfile {
  if (profile.lastStudyDate === todayStr) {
    return profile;
  }

  if (!profile.lastStudyDate) {
    return {
      ...profile,
      streakDays: 1,
      lastStudyDate: todayStr,
    };
  }

  const prevDate = new Date(`${profile.lastStudyDate}T00:00:00`);
  const currDate = new Date(`${todayStr}T00:00:00`);
  const diffDays = Math.round((currDate.getTime() - prevDate.getTime()) / (24 * 3600 * 1000));

  if (diffDays === 1) {
    return {
      ...profile,
      streakDays: profile.streakDays + 1,
      lastStudyDate: todayStr,
    };
  }

  if (diffDays === 2 && profile.streakFreezes > 0) {
    return {
      ...profile,
      streakDays: profile.streakDays + 1,
      streakFreezes: profile.streakFreezes - 1,
      lastStudyDate: todayStr,
    };
  }

  return {
    ...profile,
    streakDays: 1,
    lastStudyDate: todayStr,
  };
}

export function evaluateNewBadges(profile: UserProfile): Badge[] {
  const newlyUnlocked: Badge[] = [];
  const now = Date.now();

  const check = (id: string, condition: boolean) => {
    if (condition && !profile.unlockedBadges[id]) {
      const meta = BADGE_CATALOG.find((b) => b.id === id);
      if (meta) {
        newlyUnlocked.push({ ...meta, unlockedAt: now });
      }
    }
  };

  check('first_spark', profile.totalReviews >= 1);
  check('combo_5', profile.bestCombo >= 5);
  check('combo_10', profile.bestCombo >= 10);
  check('streak_3', profile.streakDays >= 3);
  check('streak_7', profile.streakDays >= 7);
  check('rescue_hero', profile.totalRescued >= 5);
  check('polyglot_100', profile.totalReviews >= 100);
  check('treasure_hunter', profile.chestsOpened >= 3);

  return newlyUnlocked;
}

export function rollChestReward(seed: number = Math.random()): ChestReward {
  const r = seed;
  if (r < 0.25) {
    return {
      id: `reward-${Date.now()}`,
      type: 'streak_freeze',
      title: 'Khiên Bảo Vệ Streak +1',
      description: 'Tự động bảo vệ chuỗi ngày học nếu bạn lỡ bận 1 ngày!',
      amount: 1,
    };
  }
  if (r < 0.65) {
    return {
      id: `reward-${Date.now()}`,
      type: 'xp_bonus',
      title: 'Tinh Thể Trí Nhớ (+50 XP)',
      description: 'Phần thưởng bất ngờ cho phiên Active Recall xuất sắc!',
      amount: 50,
    };
  }
  return {
    id: `reward-${Date.now()}`,
    type: 'xp_bonus',
    title: 'Rương Vàng Hiếm (+100 XP)',
    description: 'Cú hích dopamine xứng đáng cho sự bền bỉ của bạn!',
    amount: 100,
  };
}

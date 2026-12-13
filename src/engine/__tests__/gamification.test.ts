import { describe, expect, it } from 'vitest';
import type { UserProfile } from '../../types/vocab';
import { evaluateNewBadges } from '../gamification';

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    xp: 0,
    streakDays: 0,
    streakFreezes: 1,
    lastStudyDate: null,
    totalReviews: 0,
    totalCorrect: 0,
    totalRescued: 0,
    bestCombo: 0,
    chestsOpened: 0,
    unlockedBadges: {},
    dailyReviewCounts: {},
    ...overrides,
  };
}

describe('Gamification Badges', () => {
  it('only unlocks rescue_hero once totalRescued reaches 5', () => {
    const p4 = makeProfile({ totalReviews: 4, totalRescued: 4 });
    expect(evaluateNewBadges(p4).some((b) => b.id === 'rescue_hero')).toBe(false);

    const p5 = makeProfile({ totalReviews: 5, totalRescued: 5 });
    expect(evaluateNewBadges(p5).some((b) => b.id === 'rescue_hero')).toBe(true);
  });
});

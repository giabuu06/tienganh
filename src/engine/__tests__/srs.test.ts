import { describe, expect, it } from 'vitest';
import type { SRSState } from '../../types/vocab';
import {
  applySleepAware,
  computeAwakeElapsedMs,
  computeMemoryHealth,
  createInitialSRS,
  DEFAULT_SLEEP_CONFIG,
  scheduleNextReview,
} from '../srs';
import { deriveMasteryLevel } from '../mastery';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe('SRS Engine (Short-term + FSRS + Sleep-aware + Memory Decay)', () => {
  it('progresses through short-term steps (10m -> 1h -> 4h -> 1d) and graduates to long-term FSRS (~3d -> 7d+)', () => {
    const start = new Date(2026, 5, 10, 9, 0, 0).getTime(); // 09:00 AM
    const sleepOff = { ...DEFAULT_SLEEP_CONFIG, enabled: false };

    let srs = createInitialSRS(start);
    expect(deriveMasteryLevel(srs)).toBe(1);

    // First review: Good -> 1h
    srs = scheduleNextReview(srs, 3, start, sleepOff);
    expect(srs.phase).toBe('short_term');
    expect(srs.stepIndex).toBe(1);
    expect(srs.nextReviewAt - start).toBe(60 * MIN);
    expect(deriveMasteryLevel(srs)).toBe(2);

    // 1h later: Good -> 4h
    const t2 = srs.nextReviewAt;
    srs = scheduleNextReview(srs, 3, t2, sleepOff);
    expect(srs.stepIndex).toBe(2);
    expect(srs.nextReviewAt - t2).toBe(240 * MIN);
    expect(deriveMasteryLevel(srs)).toBe(2);

    // 4h later: Good -> 1d
    const t3 = srs.nextReviewAt;
    srs = scheduleNextReview(srs, 3, t3, sleepOff);
    expect(srs.stepIndex).toBe(3);
    expect(srs.nextReviewAt - t3).toBe(DAY);
    expect(deriveMasteryLevel(srs)).toBe(3);

    // 1d later: Good -> graduates to FSRS (3 days)
    const t4 = srs.nextReviewAt;
    srs = scheduleNextReview(srs, 3, t4, sleepOff);
    expect(srs.phase).toBe('long_term');
    expect(srs.stability).toBe(3);
    expect(srs.nextReviewAt - t4).toBe(3 * DAY);

    // 3d later: Good -> ~7 days
    const t5 = srs.nextReviewAt;
    srs = scheduleNextReview(srs, 3, t5, sleepOff);
    expect(srs.phase).toBe('long_term');
    expect(srs.stability).toBeGreaterThanOrEqual(6);
    expect(srs.stability).toBeLessThanOrEqual(9);
  });

  it('drops card immediately back to Leitner Box 1 (10m, Lv 1) when rated Again (1)', () => {
    const start = new Date(2026, 5, 10, 10, 0, 0).getTime();
    let srs: SRSState = {
      phase: 'long_term',
      stepIndex: 4,
      stability: 14,
      difficulty: 4.5,
      reps: 8,
      lapses: 0,
      lastReviewedAt: start - 14 * DAY,
      nextReviewAt: start,
    };

    srs = scheduleNextReview(srs, 1, start, DEFAULT_SLEEP_CONFIG);
    expect(srs.phase).toBe('short_term');
    expect(srs.stepIndex).toBe(0);
    expect(srs.lapses).toBe(1);
    expect(srs.nextReviewAt - start).toBe(10 * MIN);
    expect(deriveMasteryLevel(srs, 1)).toBe(1);
  });

  it('shifts 22:00 + 4h (= 02:00 AM) automatically to 07:00 AM next morning (Sleep-aware)', () => {
    const tenPm = new Date(2026, 5, 10, 22, 0, 0, 0).getTime();
    const rawTarget = tenPm + 4 * HOUR; // 02:00 AM June 11
    const { adjustedMs, wasSleepShifted } = applySleepAware(rawTarget, DEFAULT_SLEEP_CONFIG);

    const adjustedDate = new Date(adjustedMs);
    expect(wasSleepShifted).toBe(true);
    expect(adjustedDate.getDate()).toBe(11);
    expect(adjustedDate.getHours()).toBe(7);
    expect(adjustedDate.getMinutes()).toBe(0);
  });

  it('freezes memory decay during sleep window (23:00 -> 07:00)', () => {
    const tenPm = new Date(2026, 5, 10, 22, 0, 0, 0).getTime();
    const elevenPm = new Date(2026, 5, 10, 23, 0, 0, 0).getTime();
    const sevenAm = new Date(2026, 5, 11, 7, 0, 0, 0).getTime();

    // Only 1 awake hour elapsed between 22:00 and 07:00
    const awakeMs = computeAwakeElapsedMs(tenPm, sevenAm, DEFAULT_SLEEP_CONFIG);
    expect(awakeMs).toBe(1 * HOUR);

    const card = {
      srs: {
        phase: 'short_term' as const,
        stepIndex: 2,
        stability: 0,
        difficulty: 5,
        reps: 2,
        lapses: 0,
        lastReviewedAt: tenPm,
        nextReviewAt: sevenAm + 3 * HOUR, // 4 awake hours total
      },
    };

    const healthAtSleepStart = computeMemoryHealth(card, elevenPm, DEFAULT_SLEEP_CONFIG);
    const healthAtWakeUp = computeMemoryHealth(card, sevenAm, DEFAULT_SLEEP_CONFIG);
    expect(healthAtWakeUp).toBe(healthAtSleepStart);

    // At due time, health hits ~30%
    const healthAtDue = computeMemoryHealth(card, sevenAm + 3 * HOUR, DEFAULT_SLEEP_CONFIG);
    expect(healthAtDue).toBe(30);

    // Overdue drops below 30%
    const healthOverdue = computeMemoryHealth(card, sevenAm + 6 * HOUR, DEFAULT_SLEEP_CONFIG);
    expect(healthOverdue).toBeLessThan(30);
  });
});

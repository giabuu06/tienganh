import type { Rating, SleepConfig, SRSState, VocabCard } from '../types/vocab';

export const SHORT_TERM_STEPS_MINUTES = [10, 60, 240, 1440] as const; // 10m, 1h, 4h, 1d
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export const DEFAULT_SLEEP_CONFIG: SleepConfig = {
  enabled: true,
  sleepStartHour: 23,
  sleepEndHour: 7,
};

export function createInitialSRS(nowMs: number = Date.now()): SRSState {
  return {
    phase: 'new',
    stepIndex: 0,
    stability: 0,
    difficulty: 5.0,
    reps: 0,
    lapses: 0,
    lastReviewedAt: nowMs,
    nextReviewAt: nowMs,
    wasSleepShifted: false,
  };
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/** Checks if local hour of `tsMs` falls inside sleep window [sleepStartHour, sleepEndHour) */
export function isInSleepWindow(tsMs: number, sleep: SleepConfig): boolean {
  if (!sleep.enabled) return false;
  const { sleepStartHour, sleepEndHour } = sleep;
  if (sleepStartHour === sleepEndHour) return false;

  const d = new Date(tsMs);
  const hour = d.getHours() + d.getMinutes() / 60;

  if (sleepStartHour > sleepEndHour) {
    // Overnight window e.g. 23:00 -> 07:00
    return hour >= sleepStartHour || hour < sleepEndHour;
  }
  // Same-day window e.g. 01:00 -> 06:00
  return hour >= sleepStartHour && hour < sleepEndHour;
}

/**
 * If `targetMs` lands inside the configured sleep window, push it forward
 * to the next wake-up hour (`sleepEndHour:00:00.000` local time).
 */
export function applySleepAware(
  targetMs: number,
  sleep: SleepConfig
): { adjustedMs: number; wasSleepShifted: boolean } {
  if (!isInSleepWindow(targetMs, sleep)) {
    return { adjustedMs: targetMs, wasSleepShifted: false };
  }

  const d = new Date(targetMs);
  const wake = new Date(targetMs);
  wake.setHours(sleep.sleepEndHour, 0, 0, 0);

  // If overnight window and current time is >= sleepStartHour (e.g. 23:30), wake-up is tomorrow
  if (sleep.sleepStartHour > sleep.sleepEndHour && d.getHours() >= sleep.sleepStartHour) {
    wake.setDate(wake.getDate() + 1);
  } else if (wake.getTime() <= targetMs) {
    wake.setDate(wake.getDate() + 1);
  }

  return { adjustedMs: wake.getTime(), wasSleepShifted: true };
}

/**
 * Computes milliseconds spent AWAKE between `fromMs` and `toMs` (excluding sleep intervals).
 * Walks day-by-day so even multi-day spans are exact and O(days) instead of O(minutes).
 */
export function computeAwakeElapsedMs(
  fromMs: number,
  toMs: number,
  sleep: SleepConfig
): number {
  if (toMs <= fromMs) return 0;
  const total = toMs - fromMs;
  if (!sleep.enabled || sleep.sleepStartHour === sleep.sleepEndHour) {
    return total;
  }

  let sleepOverlap = 0;

  // Start one day before `fromMs`'s midnight to capture overnight intervals starting the previous evening
  const cursor = new Date(fromMs);
  cursor.setHours(0, 0, 0, 0);
  cursor.setDate(cursor.getDate() - 1);

  const endLimit = toMs + DAY_MS;

  while (cursor.getTime() < endLimit) {
    const winStart = new Date(cursor);
    winStart.setHours(sleep.sleepStartHour, 0, 0, 0);

    const winEnd = new Date(cursor);
    winEnd.setHours(sleep.sleepEndHour, 0, 0, 0);
    if (sleep.sleepStartHour > sleep.sleepEndHour) {
      winEnd.setDate(winEnd.getDate() + 1);
    }

    const overlapStart = Math.max(fromMs, winStart.getTime());
    const overlapEnd = Math.min(toMs, winEnd.getTime());
    if (overlapEnd > overlapStart) {
      sleepOverlap += overlapEnd - overlapStart;
    }

    cursor.setDate(cursor.getDate() + 1);
  }

  return Math.max(0, total - sleepOverlap);
}

/**
 * FSRS retrievability R(t) = (1 + 19/81 * t / S)^(-0.5)
 * At t = S days, R = 0.90.
 */
export function computeFsrsRetrievability(awakeDays: number, stabilityDays: number): number {
  if (stabilityDays <= 0) return 0;
  if (awakeDays <= 0) return 1;
  return Math.pow(1 + (19 / 81) * (awakeDays / stabilityDays), -0.5);
}

/**
 * Computes Memory Decay Bar health (0..100%) in real time, freezing decay during sleep hours.
 * - Immediately after review: 100%
 * - Halfway through awake due window: ~46%
 * - Exactly at due date (ratio = 1.0): 30%
 * - Overdue (ratio > 1.0): < 30% (triggers "Cứu từ sắp quên")
 */
export function computeMemoryHealth(
  card: Pick<VocabCard, 'srs'>,
  nowMs: number,
  sleep: SleepConfig
): number {
  const { srs } = card;
  if (srs.phase === 'new') return 100;
  if (nowMs <= srs.lastReviewedAt) return 100;

  const awakeElapsed = computeAwakeElapsedMs(srs.lastReviewedAt, nowMs, sleep);
  const dueWindow = Math.max(
    MINUTE_MS,
    computeAwakeElapsedMs(srs.lastReviewedAt, srs.nextReviewAt, sleep)
  );

  const ratio = awakeElapsed / dueWindow;
  const health = Math.round(100 * Math.pow(1 + 2.3333 * ratio, -1));
  return clamp(health, 1, 100);
}

/**
 * Advances SRS state given a user Rating (1=Again, 2=Hard, 3=Good, 4=Easy).
 * Layer 1 (Short-term): 10m -> 1h -> 4h -> 1d
 * Layer 2 (Long-term FSRS): Stability S & Difficulty D growth (3d -> 7d -> 14d -> 30d...)
 * Failure (Again) drops immediately to Leitner Box 1 (short_term step 0 = 10m).
 * Layer 3 (Sleep-aware): Reschedules overnight reviews to sleepEndHour (07:00).
 */
export function scheduleNextReview(
  prev: SRSState,
  rating: Rating,
  nowMs: number,
  sleep: SleepConfig
): SRSState {
  const reps = prev.reps + 1;

  // Rating 1 (Quên): Immediate reset to Leitner Box 1 (10m)
  if (rating === 1) {
    const rawNext = nowMs + SHORT_TERM_STEPS_MINUTES[0] * MINUTE_MS;
    const { adjustedMs, wasSleepShifted } = applySleepAware(rawNext, sleep);
    return {
      phase: 'short_term',
      stepIndex: 0,
      stability: prev.stability > 0 ? Math.max(1, Number((prev.stability * 0.35).toFixed(2))) : 0,
      difficulty: clamp(Number((prev.difficulty + 1.2).toFixed(2)), 1, 10),
      reps,
      lapses: prev.lapses + 1,
      lastReviewedAt: nowMs,
      nextReviewAt: adjustedMs,
      wasSleepShifted,
    };
  }

  // Short-term / New phase
  if (prev.phase === 'new' || prev.phase === 'short_term') {
    const currentStep = prev.phase === 'new' ? 0 : prev.stepIndex;

    let nextStep = currentStep;
    if (prev.phase === 'new') {
      // First encounter: Hard -> stay 10m (step 0), Good -> 1h (step 1), Easy -> 1d (step 3)
      if (rating === 2) nextStep = 0;
      else if (rating === 3) nextStep = 1;
      else nextStep = 3;
    } else {
      if (rating === 2) nextStep = currentStep; // Hard repeats current step
      else if (rating === 3) nextStep = currentStep + 1; // Good advances 1 step
      else nextStep = currentStep + 2; // Easy skips a step
    }

    // Still within short-term steps (0..3: 10m, 1h, 4h, 1d)
    if (nextStep < SHORT_TERM_STEPS_MINUTES.length) {
      const minutes = SHORT_TERM_STEPS_MINUTES[nextStep];
      const rawNext = nowMs + minutes * MINUTE_MS;
      const { adjustedMs, wasSleepShifted } = applySleepAware(rawNext, sleep);
      return {
        phase: 'short_term',
        stepIndex: nextStep,
        stability: prev.stability,
        difficulty: clamp(Number((prev.difficulty - 0.25 * (rating - 3)).toFixed(2)), 1, 10),
        reps,
        lapses: prev.lapses,
        lastReviewedAt: nowMs,
        nextReviewAt: adjustedMs,
        wasSleepShifted,
      };
    }

    // Graduate from short-term (past 1d) into Long-Term FSRS (~3d -> 7d -> 14d -> 30d)
    const initialS = rating === 2 ? 2.0 : rating === 3 ? 3.0 : 5.0;
    const rawNext = nowMs + initialS * DAY_MS;
    const { adjustedMs, wasSleepShifted } = applySleepAware(rawNext, sleep);
    return {
      phase: 'long_term',
      stepIndex: SHORT_TERM_STEPS_MINUTES.length,
      stability: initialS,
      difficulty: clamp(Number((prev.difficulty - 0.4 * (rating - 3)).toFixed(2)), 1, 10),
      reps,
      lapses: prev.lapses,
      lastReviewedAt: nowMs,
      nextReviewAt: adjustedMs,
      wasSleepShifted,
    };
  }

  // Long-term FSRS phase
  const awakeDays = Math.max(
    0.1,
    computeAwakeElapsedMs(prev.lastReviewedAt, nowMs, sleep) / DAY_MS
  );
  const oldS = Math.max(1, prev.stability || 3);
  const r = computeFsrsRetrievability(awakeDays, oldS);

  const newD = clamp(Number((prev.difficulty - 0.6 * (rating - 3)).toFixed(2)), 1, 10);

  // Calibrated FSRS growth factor so Good reviews progress ~3d -> ~7d -> ~15d -> ~31d
  const ratingMult = rating === 2 ? 0.55 : rating === 3 ? 1.0 : 1.38;
  const difficultyFactor = (11 - newD) / 6; // ~1.0 at D=5
  const retrievabilityBonus = 1 + (1 - r) * 1.4;
  const baseGrowth = 1 + 1.32 * ratingMult * difficultyFactor * retrievabilityBonus * Math.pow(oldS, -0.1);

  const nextS = clamp(
    Number(Math.max(rating === 2 ? oldS * 1.2 : oldS * 1.5, oldS * baseGrowth).toFixed(1)),
    1,
    365
  );

  const rawNext = nowMs + Math.round(nextS) * DAY_MS;
  const { adjustedMs, wasSleepShifted } = applySleepAware(rawNext, sleep);

  return {
    phase: 'long_term',
    stepIndex: SHORT_TERM_STEPS_MINUTES.length,
    stability: nextS,
    difficulty: newD,
    reps,
    lapses: prev.lapses,
    lastReviewedAt: nowMs,
    nextReviewAt: adjustedMs,
    wasSleepShifted,
  };
}

export function formatIntervalLabel(fromMs: number, toMs: number): string {
  const diffMs = Math.max(0, toMs - fromMs);
  const mins = Math.round(diffMs / MINUTE_MS);
  if (mins < 60) return `${Math.max(1, mins)} phút`;
  const hours = Math.round(diffMs / HOUR_MS);
  if (hours < 24) return `${hours} giờ`;
  const days = Math.round(diffMs / DAY_MS);
  if (days < 30) return `${days} ngày`;
  const months = Math.round(days / 30);
  return `${months} tháng`;
}

export function previewNextIntervals(
  srs: SRSState,
  nowMs: number,
  sleep: SleepConfig
): Record<Rating, { label: string; shifted: boolean }> {
  const ratings: Rating[] = [1, 2, 3, 4];
  const result = {} as Record<Rating, { label: string; shifted: boolean }>;
  for (const r of ratings) {
    const simulated = scheduleNextReview(srs, r, nowMs, sleep);
    result[r] = {
      label: formatIntervalLabel(nowMs, simulated.nextReviewAt),
      shifted: Boolean(simulated.wasSleepShifted),
    };
  }
  return result;
}

export function isCardDue(card: Pick<VocabCard, 'srs'>, nowMs: number): boolean {
  return card.srs.phase === 'new' || card.srs.nextReviewAt <= nowMs;
}

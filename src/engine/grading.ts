import type { Rating } from '../types/vocab';

export function normalizeAnswer(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:'"()[\]{}]/g, '')
    .replace(/\s+/g, ' ');
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);

  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

export interface TextGradeResult {
  isExact: boolean;
  isTypoAccepted: boolean; // 1-char typo on words >= 4 chars
  distance: number;
  suggestedRating: Rating;
  feedbackVi: string;
}

/**
 * Grades Cloze / Dictation typed answers and maps to SRS Rating:
 * - Wrong (distance > 1 or empty) -> 1 (Quên)
 * - 1-char typo OR used hint OR slow (> 12s) -> 2 (Khó)
 * - Exact without hint in normal time (4.5s - 12s) -> 3 (Tốt)
 * - Exact without hint very fast (<= 4.5s) -> 4 (Dễ)
 */
export function gradeTypedAnswer(params: {
  input: string;
  expected: string;
  elapsedMs: number;
  usedHint: boolean;
}): TextGradeResult {
  const normInput = normalizeAnswer(params.input);
  const normExpected = normalizeAnswer(params.expected);

  if (!normInput) {
    return {
      isExact: false,
      isTypoAccepted: false,
      distance: normExpected.length,
      suggestedRating: 1,
      feedbackVi: 'Bạn chưa nhập đáp án.',
    };
  }

  const distance = levenshteinDistance(normInput, normExpected);
  const isExact = distance === 0;
  const isTypoAccepted = !isExact && normExpected.length >= 4 && distance === 1;

  if (!isExact && !isTypoAccepted) {
    return {
      isExact: false,
      isTypoAccepted: false,
      distance,
      suggestedRating: 1,
      feedbackVi: `Chưa chính xác (đáp án đúng: "${params.expected}").`,
    };
  }

  if (isTypoAccepted) {
    return {
      isExact: false,
      isTypoAccepted: true,
      distance,
      suggestedRating: 2,
      feedbackVi: `Gần đúng! Sai lệch 1 ký tự — hệ thống ghi nhận mức Khó để bạn nhớ kỹ chính tả.`,
    };
  }

  if (params.usedHint || params.elapsedMs > 12000) {
    return {
      isExact: true,
      isTypoAccepted: false,
      distance: 0,
      suggestedRating: 2,
      feedbackVi: params.usedHint
        ? 'Chính xác (có dùng gợi ý) → Mức Khó.'
        : 'Chính xác nhưng cần thời gian suy nghĩ hơi lâu → Mức Khó.',
    };
  }

  if (params.elapsedMs <= 4500) {
    return {
      isExact: true,
      isTypoAccepted: false,
      distance: 0,
      suggestedRating: 4,
      feedbackVi: 'Phản xạ cực nhanh & chính xác tuyệt đối → Mức Dễ!',
    };
  }

  return {
    isExact: true,
    isTypoAccepted: false,
    distance: 0,
    suggestedRating: 3,
    feedbackVi: 'Chính xác! → Mức Tốt.',
  };
}

/**
 * Grades a single word in Speed Match based on mistakes, completion speed, and overtime.
 * In Overtime (countdown expired), max reward is capped at Hard (2) unless 2+ mistakes -> Again (1).
 */
export function gradeSpeedMatchWord(
  mistakes: number,
  avgSecondsPerPair: number,
  isOvertime: boolean = false
): Rating {
  if (mistakes >= 2) return 1;
  if (isOvertime) return 2;
  if (mistakes === 1 || avgSecondsPerPair > 5.5) return 2;
  if (avgSecondsPerPair <= 2.5) return 4;
  return 3;
}

export interface DiffChar {
  char: string;
  status: 'match' | 'wrong' | 'missing';
}

export function buildCharDiff(input: string, expected: string): DiffChar[] {
  const a = input.trim();
  const b = expected.trim();
  const maxLen = Math.max(a.length, b.length);
  const out: DiffChar[] = [];
  for (let i = 0; i < maxLen; i++) {
    const chIn = a[i];
    const chExp = b[i];
    if (chExp === undefined) continue;
    if (chIn !== undefined && chIn.toLowerCase() === chExp.toLowerCase()) {
      out.push({ char: chExp, status: 'match' });
    } else if (chIn === undefined) {
      out.push({ char: chExp, status: 'missing' });
    } else {
      out.push({ char: chExp, status: 'wrong' });
    }
  }
  return out;
}

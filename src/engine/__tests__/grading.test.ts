import { describe, expect, it } from 'vitest';
import { buildCharDiff, gradeSpeedMatchWord, gradeTypedAnswer } from '../grading';

describe('Grading Engine (Cloze, Dictation, Speed Match)', () => {
  it('grades fast exact answer without hint as Easy (4)', () => {
    const res = gradeTypedAnswer({
      input: 'Resilience',
      expected: 'resilience',
      elapsedMs: 2800,
      usedHint: false,
    });
    expect(res.isExact).toBe(true);
    expect(res.suggestedRating).toBe(4);
  });

  it('grades normal-speed exact answer without hint as Good (3)', () => {
    const res = gradeTypedAnswer({
      input: 'resilience',
      expected: 'resilience',
      elapsedMs: 7000,
      usedHint: false,
    });
    expect(res.isExact).toBe(true);
    expect(res.suggestedRating).toBe(3);
  });

  it('grades 1-character typo on >= 4 char words as Hard (2)', () => {
    const res = gradeTypedAnswer({
      input: 'resiliance',
      expected: 'resilience',
      elapsedMs: 4000,
      usedHint: false,
    });
    expect(res.isExact).toBe(false);
    expect(res.isTypoAccepted).toBe(true);
    expect(res.suggestedRating).toBe(2);
  });

  it('grades wrong answer (>1 edit) as Again (1)', () => {
    const res = gradeTypedAnswer({
      input: 'resistant',
      expected: 'resilience',
      elapsedMs: 3000,
      usedHint: false,
    });
    expect(res.isExact).toBe(false);
    expect(res.suggestedRating).toBe(1);
  });

  it('builds accurate char diff and speed match ratings', () => {
    const diff = buildCharDiff('mitigete', 'mitigate');
    expect(diff.filter((d) => d.status === 'wrong')).toHaveLength(1);
    expect(gradeSpeedMatchWord(0, 2.0)).toBe(4);
    expect(gradeSpeedMatchWord(1, 3.0)).toBe(2);
    expect(gradeSpeedMatchWord(2, 3.0)).toBe(1);
    expect(gradeSpeedMatchWord(0, 2.0, true)).toBe(2);
    expect(gradeSpeedMatchWord(2, 2.0, true)).toBe(1);
  });
});

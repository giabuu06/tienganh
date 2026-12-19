import { describe, expect, it, vi } from 'vitest';
import { isTransientCapacityError, runWithModelFallback } from '../gemini';

describe('gemini transient fallback helpers', () => {
  it('recognizes 503 high demand and 429 errors as transient, ignores 400 invalid key', () => {
    expect(
      isTransientCapacityError(
        new Error(
          '503 gemini-4-hydrogen is currently experiencing high demand, spikes in demand are usually temporary. Please try again later.'
        )
      )
    ).toBe(true);

    expect(isTransientCapacityError({ status: 429, message: 'Too many requests' })).toBe(true);
    expect(isTransientCapacityError({ code: 503, message: 'Service unavailable' })).toBe(true);
    expect(isTransientCapacityError(new Error('400 API key not valid. Please pass a valid API key.'))).toBe(false);
    expect(isTransientCapacityError({ status: 401, message: 'Unauthorized' })).toBe(false);
  });

  it('retries primary once on 503 then falls back to next model', async () => {
    const called: string[] = [];
    const invoke = vi.fn(async (model: string) => {
      called.push(model);
      if (model === 'gemini-4-hydrogen') {
        throw new Error('503 gemini-4-hydrogen is currently experiencing high demand');
      }
      return `ok:${model}`;
    });

    const result = await runWithModelFallback(
      ['gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
      invoke,
      { retryDelayMs: 0 }
    );

    expect(result).toBe('ok:gemini-3.5-flash-lite');
    expect(called).toEqual([
      'gemini-4-hydrogen',
      'gemini-4-hydrogen',
      'gemini-3.5-flash-lite',
    ]);
  });

  it('immediately rethrows non-transient errors without fallback', async () => {
    const called: string[] = [];
    const invoke = vi.fn(async (model: string) => {
      called.push(model);
      throw new Error('400 API key not valid');
    });

    await expect(
      runWithModelFallback(['gemini-4-hydrogen', 'gemini-3.5-flash-lite'], invoke, {
        retryDelayMs: 0,
      })
    ).rejects.toThrow('400 API key not valid');

    expect(called).toEqual(['gemini-4-hydrogen']);
  });
});

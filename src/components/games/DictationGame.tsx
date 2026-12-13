import React, { useEffect, useRef, useState } from 'react';
import { Eye, Volume2 } from 'lucide-react';
import type { Rating, VocabCard } from '../../types/vocab';
import { useApp } from '../../context/AppContext';
import { buildCharDiff, gradeTypedAnswer, type TextGradeResult } from '../../engine/grading';
import { speakEnglish } from '../../services/audio';
import { LevelBadge } from '../common/LevelBadge';

interface DictationGameProps {
  card: VocabCard;
  onRate: (rating: Rating) => void;
}

export function DictationGame({ card, onRate }: DictationGameProps) {
  const { settings, triggerSfx } = useApp();
  const [input, setInput] = useState('');
  const [usedHint, setUsedHint] = useState(false);
  const [result, setResult] = useState<TextGradeResult | null>(null);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    setInput('');
    setUsedHint(false);
    setResult(null);
    startRef.current = Date.now();
    speakEnglish(card.word, { accent: settings.audio.accent, rate: settings.audio.rate });
  }, [card.id, card.word, settings.audio.accent, settings.audio.rate]);

  useEffect(() => {
    if (!result) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        onRate(result.suggestedRating);
      } else if (e.key === '1') onRate(1);
      else if (e.key === '2') onRate(2);
      else if (e.key === '3') onRate(3);
      else if (e.key === '4') onRate(4);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [result, onRate]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (result) return;
    const elapsedMs = Date.now() - startRef.current;
    const graded = gradeTypedAnswer({
      input,
      expected: card.word,
      elapsedMs,
      usedHint,
    });
    setResult(graded);
    triggerSfx(graded.suggestedRating >= 2 ? 'correct' : 'wrong');
  };

  const diff = result ? buildCharDiff(input, card.word) : [];

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-lg md:p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <LevelBadge level={card.masteryLevel} />
          <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-bold text-purple-700 dark:bg-purple-950/60 dark:text-purple-300">
            Nghe & Viết chính tả
          </span>
        </div>

        <div className="mt-6 flex flex-col items-center rounded-2xl bg-slate-50 p-6 text-center dark:bg-slate-950">
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() =>
                speakEnglish(card.word, { accent: settings.audio.accent, rate: 1.0 })
              }
              className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-md hover:bg-indigo-700 active:scale-95"
            >
              <Volume2 className="h-5 w-5" />
              Nghe chuẩn (1.0x)
            </button>
            <button
              type="button"
              onClick={() =>
                speakEnglish(card.word, { accent: settings.audio.accent, rate: 0.75 })
              }
              className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              0.75x Chậm
            </button>
          </div>

          <p className="mt-4 text-base font-bold text-slate-800 dark:text-slate-100">
            Nghĩa: {card.meaningVi}
          </p>
          <p className="mt-1 text-xs text-slate-400">Từ loại: {card.pos}</p>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3">
          <div className="flex gap-2">
            <input
              autoFocus
              disabled={Boolean(result)}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Gõ chính xác từ bạn nghe được..."
              className="flex-1 rounded-2xl border border-slate-200 bg-white px-4 py-3 font-mono text-base font-semibold outline-none focus:border-indigo-500 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950"
            />
            {!result && (
              <button
                type="button"
                onClick={() => setUsedHint(true)}
                className="inline-flex items-center gap-1 rounded-2xl border border-slate-200 px-3.5 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                <Eye className="h-4 w-4" />
                Gợi ý
              </button>
            )}
          </div>

          {usedHint && !result && (
            <p className="font-mono text-xs text-amber-600 dark:text-amber-400">
              {card.ipaUS} · {card.word[0]}
              {'_'.repeat(Math.max(1, card.word.length - 1))}
            </p>
          )}

          {!result && (
            <button
              type="submit"
              className="w-full rounded-2xl bg-indigo-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-700"
            >
              Kiểm tra chính tả (Enter)
            </button>
          )}
        </form>

        {result && (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
              <p className="text-xs font-bold text-slate-500">So khớp từng ký tự:</p>
              <div className="mt-2 flex flex-wrap gap-1 font-mono text-xl font-extrabold">
                {diff.map((d, i) => (
                  <span
                    key={i}
                    className={`rounded px-1.5 py-0.5 ${
                      d.status === 'match'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                    }`}
                  >
                    {d.char}
                  </span>
                ))}
              </div>
              <p className="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                {result.feedbackVi}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                onClick={() => onRate(result.suggestedRating)}
                className="flex-1 rounded-2xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white hover:bg-indigo-700"
              >
                Tiếp tục
              </button>
              <div className="flex gap-1">
                {([1, 2, 3, 4] as Rating[]).map((r) => (
                  <button
                    key={r}
                    onClick={() => onRate(r)}
                    className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                  >
                    {r === 1 ? 'Quên' : r === 2 ? 'Khó' : r === 3 ? 'Tốt' : 'Dễ'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

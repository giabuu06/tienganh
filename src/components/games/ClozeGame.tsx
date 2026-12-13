import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle, Loader2, Sparkles } from 'lucide-react';
import type { ClozeItem, Rating, VocabCard } from '../../types/vocab';
import { useApp } from '../../context/AppContext';
import { gradeTypedAnswer, type TextGradeResult } from '../../engine/grading';
import { generateExtraCloze } from '../../services/gemini';
import { AudioButton } from '../common/AudioButton';
import { LevelBadge } from '../common/LevelBadge';

interface ClozeGameProps {
  card: VocabCard;
  onRate: (rating: Rating) => void;
}

export function ClozeGame({ card, onRate }: ClozeGameProps) {
  const { settings, updateCard, speak, triggerSfx, pushToast } = useApp();

  const [cloze, setCloze] = useState<ClozeItem>(() => {
    const list = card.clozeSentences;
    if (list.length > 0) {
      return list[Math.floor(Math.random() * list.length)];
    }
    return {
      id: 'fallback',
      sentence: card.exampleEn.replace(new RegExp(card.word, 'i'), '___'),
      answer: card.word,
    };
  });

  const [input, setInput] = useState('');
  const [usedHint, setUsedHint] = useState(false);
  const [result, setResult] = useState<TextGradeResult | null>(null);
  const [generating, setGenerating] = useState(false);
  const startTimeRef = useRef<number>(Date.now());

  useEffect(() => {
    const list = card.clozeSentences;
    const chosen =
      list.length > 0
        ? list[Math.floor(Math.random() * list.length)]
        : {
            id: 'fallback',
            sentence: card.exampleEn.replace(new RegExp(card.word, 'i'), '___'),
            answer: card.word,
          };
    setCloze(chosen);
    setInput('');
    setUsedHint(false);
    setResult(null);
    startTimeRef.current = Date.now();
  }, [card.id, card.clozeSentences, card.exampleEn, card.word]);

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
    const elapsedMs = Date.now() - startTimeRef.current;
    const graded = gradeTypedAnswer({
      input,
      expected: cloze.answer,
      elapsedMs,
      usedHint,
    });
    setResult(graded);
    triggerSfx(graded.suggestedRating >= 2 ? 'correct' : 'wrong');
    speak(cloze.sentence.replace('___', cloze.answer));
  };

  const handleGenerateNewCloze = async () => {
    setGenerating(true);
    try {
      const fresh = await generateExtraCloze({ card, apiKey: settings.geminiApiKey });
      setCloze(fresh);
      setInput('');
      setResult(null);
      startTimeRef.current = Date.now();
      await updateCard({
        ...card,
        clozeSentences: [...card.clozeSentences, fresh].slice(0, 6),
      });
    } catch (err) {
      pushToast({
        title: 'Chưa thể sinh câu Cloze mới',
        message: err instanceof Error ? err.message : 'Kiểm tra Gemini API Key.',
        icon: '⚠️',
      });
    } finally {
      setGenerating(false);
    }
  };

  const parts = cloze.sentence.split('___');

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-lg md:p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <LevelBadge level={card.masteryLevel} />
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              {card.pos}
            </span>
            <button
              type="button"
              disabled={generating || Boolean(result)}
              onClick={handleGenerateNewCloze}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:border-indigo-300 hover:text-indigo-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
            >
              {generating ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Sparkles className="h-3 w-3" />
              )}
              Câu mới (AI)
            </button>
          </div>
        </div>

        <p className="mt-5 text-xs font-bold uppercase tracking-wider text-slate-400">
          Điền từ phù hợp & chia đúng dạng vào chỗ trống:
        </p>

        <div className="mt-3 rounded-2xl bg-slate-50 p-5 text-lg leading-relaxed font-semibold text-slate-800 dark:bg-slate-950 dark:text-slate-100">
          {parts[0]}
          <span className="mx-1 inline-block min-w-[90px] border-b-2 border-indigo-500 px-2 text-center font-mono text-indigo-600 dark:text-indigo-400">
            {result ? cloze.answer : input || '______'}
          </span>
          {parts[1] ?? ''}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Nghĩa gợi ý: <strong className="text-slate-800 dark:text-slate-200">{card.meaningVi}</strong>
          </span>
          {cloze.hint && (
            <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
              Lưu ý: {cloze.hint}
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3">
          <div className="flex gap-2">
            <input
              autoFocus
              disabled={Boolean(result)}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Gõ từ tiếng Anh chính xác..."
              className="flex-1 rounded-2xl border border-slate-200 bg-white px-4 py-3 font-mono text-base font-semibold outline-none focus:border-indigo-500 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:disabled:bg-slate-800"
            />
            {!result && (
              <button
                type="button"
                onClick={() => setUsedHint(true)}
                className="inline-flex items-center gap-1 rounded-2xl border border-slate-200 px-3.5 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                title="Xem chữ cái đầu"
              >
                <HelpCircle className="h-4 w-4" />
                Gợi ý
              </button>
            )}
          </div>

          {usedHint && !result && (
            <p className="font-mono text-xs text-amber-600 dark:text-amber-400">
              Gợi ý chữ cái: {cloze.answer.slice(0, 2)}
              {'•'.repeat(Math.max(1, cloze.answer.length - 2))} ({cloze.answer.length} ký tự)
            </p>
          )}

          {!result && (
            <button
              type="submit"
              className="w-full rounded-2xl bg-indigo-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-700"
            >
              Kiểm tra đáp án (Enter)
            </button>
          )}
        </form>

        {result && (
          <div className="mt-5 space-y-4">
            <div
              className={`rounded-2xl border p-4 text-sm ${
                result.suggestedRating >= 3
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : result.suggestedRating === 2
                  ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                  : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold">{result.feedbackVi}</p>
                <AudioButton
                  text={cloze.sentence.replace('___', cloze.answer)}
                  size="sm"
                  label="Nghe câu"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                onClick={() => onRate(result.suggestedRating)}
                className="flex-1 rounded-2xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white hover:bg-indigo-700"
              >
                Tiếp tục (Ghi nhận mức{' '}
                {result.suggestedRating === 1
                  ? 'Quên'
                  : result.suggestedRating === 2
                  ? 'Khó'
                  : result.suggestedRating === 3
                  ? 'Tốt'
                  : 'Dễ'}
                )
              </button>
              <div className="flex gap-1">
                {([1, 2, 3, 4] as Rating[]).map((r) => (
                  <button
                    key={r}
                    onClick={() => onRate(r)}
                    className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    title="Điều chỉnh mức đánh giá SRS"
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

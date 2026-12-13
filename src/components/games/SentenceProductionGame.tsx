import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Send, Sparkles } from 'lucide-react';
import type { Rating, VocabCard } from '../../types/vocab';
import { useApp } from '../../context/AppContext';
import { gradeUserSentence, type SentenceGradeResult } from '../../services/gemini';
import { AudioButton } from '../common/AudioButton';
import { LevelBadge } from '../common/LevelBadge';

interface SentenceProductionGameProps {
  card: VocabCard;
  onRate: (rating: Rating) => void;
}

export function SentenceProductionGame({ card, onRate }: SentenceProductionGameProps) {
  const { settings, triggerSfx } = useApp();
  const [sentence, setSentence] = useState('');
  const [loading, setLoading] = useState(false);
  const [grade, setGrade] = useState<SentenceGradeResult | null>(null);

  useEffect(() => {
    setSentence('');
    setGrade(null);
  }, [card.id]);

  const suggestedRating: Rating = grade
    ? grade.score >= 88
      ? 4
      : grade.score >= 70
      ? 3
      : grade.score >= 50
      ? 2
      : 1
    : 3;

  useEffect(() => {
    if (!grade) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        onRate(suggestedRating);
      } else if (e.key === '1') onRate(1);
      else if (e.key === '2') onRate(2);
      else if (e.key === '3') onRate(3);
      else if (e.key === '4') onRate(4);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [grade, suggestedRating, onRate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sentence.trim() || loading) return;
    setLoading(true);
    try {
      const res = await gradeUserSentence({
        word: card.word,
        meaningVi: card.meaningVi,
        pos: card.pos,
        userSentence: sentence,
        apiKey: settings.geminiApiKey,
      });
      setGrade(res);
      triggerSfx(res.score >= 70 ? 'correct' : 'wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-lg md:p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <LevelBadge level={card.masteryLevel} />
          <AudioButton text={card.word} size="sm" label="Nghe từ" />
        </div>

        <div className="mt-4">
          <h3 className="text-3xl font-extrabold">{card.word}</h3>
          <p className="mt-1 text-sm font-bold text-indigo-600 dark:text-indigo-400">
            ({card.pos}) {card.meaningVi}
          </p>
          {card.collocations.length > 0 && (
            <p className="mt-2 text-xs text-slate-500">
              Gợi ý cụm từ: {card.collocations.join(' · ')}
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
            Tự đặt 1 câu tiếng Anh hoàn chỉnh dùng từ "{card.word}" để AI chấm lỗi:
          </label>
          <textarea
            rows={3}
            disabled={Boolean(grade)}
            value={sentence}
            onChange={(e) => setSentence(e.target.value)}
            placeholder={`Ví dụ áp dụng "${card.word}" trong ngữ cảnh thực tế...`}
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950"
          />

          {!grade && (
            <button
              disabled={loading || sentence.trim().length < 5}
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  AI đang chấm ngữ pháp & độ tự nhiên...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Nộp câu cho AI chấm điểm
                </>
              )}
            </button>
          )}
        </form>

        {grade && (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-emerald-800 dark:text-emerald-200">
                  <Sparkles className="h-4 w-4" />
                  Điểm AI: {grade.score}/100
                </span>
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  {grade.isNatural ? 'Tự nhiên ✓' : 'Cần chỉnh sửa'}
                </span>
              </div>

              <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
                {grade.feedbackVi}
              </p>

              {grade.correctedSentence && (
                <div className="mt-3 rounded-xl bg-white p-3 text-xs dark:bg-slate-900">
                  <p className="font-bold text-slate-500">Câu gợi ý chuẩn hơn:</p>
                  <p className="mt-1 font-semibold text-indigo-700 dark:text-indigo-300">
                    “{grade.correctedSentence}”
                  </p>
                </div>
              )}

              {grade.grammarNotes.length > 0 && (
                <ul className="mt-2.5 list-disc space-y-1 pl-4 text-xs text-slate-600 dark:text-slate-300">
                  {grade.grammarNotes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => onRate(suggestedRating)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white hover:bg-indigo-700"
              >
                <CheckCircle2 className="h-4 w-4" />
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

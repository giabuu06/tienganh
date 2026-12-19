import { useEffect, useMemo, useState } from 'react';
import { Timer, Zap } from 'lucide-react';
import type { Rating, VocabCard } from '../../types/vocab';
import { useApp } from '../../context/AppContext';
import { gradeSpeedMatchWord } from '../../engine/grading';

interface SpeedMatchGameProps {
  primaryCards: VocabCard[];
  distractors: VocabCard[];
  onComplete: (results: { cardId: string; rating: Rating }[]) => void;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function SpeedMatchGame({ primaryCards, distractors, onComplete }: SpeedMatchGameProps) {
  const { speak, triggerSfx } = useApp();

  const allPool = useMemo(() => {
    const map = new Map<string, VocabCard>();
    for (const c of [...primaryCards, ...distractors]) map.set(c.id, c);
    return Array.from(map.values()).slice(0, 6);
  }, [primaryCards, distractors]);

  const canSynonymMode = useMemo(
    () => allPool.filter((c) => c.synonyms.length > 0).length >= Math.min(3, allPool.length),
    [allPool]
  );

  const [matchMode, setMatchMode] = useState<'meaning' | 'synonym'>('meaning');
  const totalBudgetSec = Math.max(16, allPool.length * 8);

  const leftItems = useMemo(() => shuffle(allPool), [allPool]);
  const rightItems = useMemo(() => shuffle(allPool), [allPool]);

  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<Set<string>>(new Set());
  const [justMatchedId, setJustMatchedId] = useState<string | null>(null);
  const [mistakesByCard, setMistakesByCard] = useState<Record<string, number>>({});
  const [shakePair, setShakePair] = useState<[string, string] | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const remainingSec = Math.max(0, totalBudgetSec - elapsedSec);
  const isOvertime = remainingSec === 0;
  const timePct = Math.round((remainingSec / totalBudgetSec) * 100);

  const tryMatch = (leftId: string, rightId: string) => {
    if (leftId === rightId) {
      triggerSfx('correct');
      const card = allPool.find((c) => c.id === leftId);
      if (card) speak(card.word);

      const nextMatched = new Set(matchedIds);
      nextMatched.add(leftId);
      setMatchedIds(nextMatched);
      setJustMatchedId(leftId);
      setTimeout(() => {
        setJustMatchedId((curr) => (curr === leftId ? null : curr));
      }, 450);
      setSelectedLeft(null);
      setSelectedRight(null);

      if (nextMatched.size === allPool.length) {
        const avgSec = elapsedSec / Math.max(1, allPool.length);
        const primaryIds = new Set(primaryCards.map((c) => c.id));
        const outcomes = allPool
          .filter((c) => primaryIds.has(c.id) || primaryCards.length === 0)
          .map((c) => ({
            cardId: c.id,
            rating: gradeSpeedMatchWord(mistakesByCard[c.id] ?? 0, avgSec, isOvertime),
          }));
        setTimeout(() => onComplete(outcomes), 450);
      }
    } else {
      triggerSfx('wrong');
      setMistakesByCard((prev) => ({
        ...prev,
        [leftId]: (prev[leftId] ?? 0) + 1,
        [rightId]: (prev[rightId] ?? 0) + 1,
      }));
      setShakePair([leftId, rightId]);
      setTimeout(() => {
        setShakePair(null);
        setSelectedLeft(null);
        setSelectedRight(null);
      }, 380);
    }
  };

  const handleLeftClick = (id: string) => {
    if (matchedIds.has(id)) return;
    setSelectedLeft(id);
    if (selectedRight) tryMatch(id, selectedRight);
  };

  const handleRightClick = (id: string) => {
    if (matchedIds.has(id)) return;
    setSelectedRight(id);
    if (selectedLeft) tryMatch(selectedLeft, id);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="space-y-3 rounded-2xl border border-sky-200 bg-sky-50/80 px-4 py-3 dark:border-sky-900 dark:bg-sky-950/40">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <div>
              <p className="text-sm font-extrabold text-sky-950 dark:text-sky-100">
                Lv 2 · Speed Match
              </p>
              <p className="text-xs text-sky-700 dark:text-sky-300">
                {matchMode === 'synonym'
                  ? 'Ghép cặp Từ – Từ đồng nghĩa (Synonyms)'
                  : 'Ghép cặp Từ tiếng Anh – Nghĩa tiếng Việt'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canSynonymMode && (
              <button
                type="button"
                onClick={() =>
                  setMatchMode((m) => (m === 'meaning' ? 'synonym' : 'meaning'))
                }
                className="rounded-xl border border-sky-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-200"
              >
                {matchMode === 'meaning' ? 'Đổi sang: Đồng nghĩa' : 'Đổi sang: Nghĩa Việt'}
              </button>
            )}

            <div
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-sm font-bold shadow-xs ${
                isOvertime
                  ? 'bg-rose-600 text-white'
                  : remainingSec <= 10
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  : 'bg-white text-slate-800 dark:bg-slate-900 dark:text-slate-100'
              }`}
            >
              <Timer className="h-4 w-4" />
              {isOvertime ? 'Hết giờ (Overtime)' : `${remainingSec}s`}
            </div>
          </div>
        </div>

        {/* Countdown progress bar */}
        <div className="h-1.5 overflow-hidden rounded-full bg-sky-200/70 dark:bg-slate-800">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              isOvertime
                ? 'bg-rose-500'
                : timePct < 35
                ? 'bg-amber-500'
                : 'bg-emerald-500'
            }`}
            style={{ width: `${isOvertime ? 100 : Math.max(4, timePct)}%` }}
          />
        </div>
        {isOvertime && (
          <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
            Đã hết thời gian chuẩn — hãy ghép nốt để ôn từ (mức tối đa ghi nhận là Khó).
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 md:gap-4">
        {/* English Words */}
        <div className="space-y-2.5">
          {leftItems.map((item) => {
            const isMatched = matchedIds.has(item.id);
            const isJustMatched = justMatchedId === item.id;
            const isSelected = selectedLeft === item.id;
            const isShaking = shakePair && shakePair[0] === item.id;
            return (
              <button
                key={item.id}
                disabled={isMatched}
                onClick={() => handleLeftClick(item.id)}
                className={`w-full rounded-2xl border px-4 py-3.5 text-left transition ${
                  isShaking ? 'animate-shake border-rose-500 bg-rose-50 dark:bg-rose-950/50' : ''
                } ${
                  isJustMatched
                    ? 'animate-pop border-emerald-400 bg-emerald-100 text-emerald-800 shadow-lg shadow-emerald-500/25 ring-2 ring-emerald-400/60 dark:border-emerald-500 dark:bg-emerald-900/60 dark:text-emerald-100'
                    : isMatched
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700 opacity-55 dark:border-emerald-900 dark:bg-emerald-950/30'
                    : isSelected
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-md'
                    : 'border-slate-200 bg-white hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <p className="text-sm font-extrabold md:text-base">{item.word}</p>
                <p className={`text-[11px] ${isSelected ? 'text-indigo-100' : 'text-slate-400'}`}>
                  {item.pos}
                </p>
              </button>
            );
          })}
        </div>

        {/* Vietnamese Meanings or Synonyms */}
        <div className="space-y-2.5">
          {rightItems.map((item) => {
            const isMatched = matchedIds.has(item.id);
            const isJustMatched = justMatchedId === item.id;
            const isSelected = selectedRight === item.id;
            const isShaking = shakePair && shakePair[1] === item.id;
            const rightLabel =
              matchMode === 'synonym' && item.synonyms.length > 0
                ? item.synonyms.slice(0, 2).join(' / ')
                : item.meaningVi;

            return (
              <button
                key={item.id}
                disabled={isMatched}
                onClick={() => handleRightClick(item.id)}
                className={`w-full rounded-2xl border px-4 py-3.5 text-left transition ${
                  isShaking ? 'animate-shake border-rose-500 bg-rose-50 dark:bg-rose-950/50' : ''
                } ${
                  isJustMatched
                    ? 'animate-pop border-emerald-400 bg-emerald-100 text-emerald-800 shadow-lg shadow-emerald-500/25 ring-2 ring-emerald-400/60 dark:border-emerald-500 dark:bg-emerald-900/60 dark:text-emerald-100'
                    : isMatched
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700 opacity-55 dark:border-emerald-900 dark:bg-emerald-950/30'
                    : isSelected
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-md'
                    : 'border-slate-200 bg-white hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <p className="line-clamp-2 text-xs font-semibold md:text-sm">{rightLabel}</p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

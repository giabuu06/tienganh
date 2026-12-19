import { useEffect, useMemo, useState } from 'react';
import { Lightbulb, RotateCw } from 'lucide-react';
import type { Rating, VocabCard } from '../../types/vocab';
import { useApp } from '../../context/AppContext';
import { previewNextIntervals } from '../../engine/srs';
import { AudioButton } from '../common/AudioButton';
import { LevelBadge } from '../common/LevelBadge';

interface SmartFlashcardProps {
  card: VocabCard;
  onRate: (rating: Rating) => void;
}

export function SmartFlashcard({ card, onRate }: SmartFlashcardProps) {
  const { settings, speak, triggerSfx } = useApp();
  const [flipped, setFlipped] = useState(false);

  const previews = useMemo(
    () => previewNextIntervals(card.srs, Date.now(), settings.sleep),
    [card.srs, settings.sleep]
  );

  useEffect(() => {
    setFlipped(false);
    speak(card.word);
  }, [card.id, card.word, speak]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped((f) => {
          triggerSfx('flip');
          return !f;
        });
      } else if (flipped) {
        if (e.key === '1') onRate(1);
        else if (e.key === '2') onRate(2);
        else if (e.key === '3') onRate(3);
        else if (e.key === '4') onRate(4);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flipped, onRate, triggerSfx]);

  const handleFlip = () => {
    triggerSfx('flip');
    setFlipped((f) => !f);
  };

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="perspective-1200">
        <div
          onClick={handleFlip}
          className={`transform-style-3d card-flip-spring relative min-h-[340px] w-full cursor-pointer hover:-translate-y-0.5 ${
            flipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* Front */}
          <div className="backface-hidden absolute inset-0 flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xl md:p-8 dark:border-slate-800 dark:bg-slate-900">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-indigo-50/70 to-transparent dark:from-indigo-950/30" />
            <div className="flex items-center justify-between">
              <LevelBadge level={card.masteryLevel} />
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {card.pos}
              </span>
            </div>

            <div className="my-auto py-6 text-center">
              <h2 className="text-4xl font-extrabold tracking-tight text-slate-900 md:text-5xl dark:text-white">
                {card.word}
              </h2>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 font-mono text-sm text-slate-500">
                <span>US {card.ipaUS}</span>
                {card.ipaUK && card.ipaUK !== card.ipaUS && <span>· UK {card.ipaUK}</span>}
              </div>

              <div className="mt-5 flex justify-center gap-2">
                <AudioButton text={card.word} accent="en-US" label="US" />
                <AudioButton text={card.word} accent="en-GB" label="UK" />
              </div>

              {card.mnemonic.roots && (
                <p className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                  <Lightbulb className="h-3.5 w-3.5" />
                  Gợi ý gốc từ: {card.mnemonic.roots}
                </p>
              )}
            </div>

            <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-400">
              <RotateCw className="h-3.5 w-3.5" />
              Nhấn thẻ hoặc phím Space để xem nghĩa & ví dụ
            </div>
          </div>

          {/* Back */}
          <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col justify-between overflow-y-auto rounded-3xl border border-indigo-200 bg-white p-6 shadow-xl md:p-8 dark:border-indigo-900 dark:bg-slate-900">
            <div>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-2xl font-extrabold text-indigo-700 dark:text-indigo-300">
                    {card.meaningVi}
                  </h3>
                  <p className="mt-0.5 text-xs italic text-slate-500">{card.definitionEn}</p>
                </div>
                <AudioButton text={card.exampleEn} size="sm" label="Đọc câu" />
              </div>

              <div className="mt-4 rounded-2xl bg-slate-50 p-3.5 text-sm dark:bg-slate-950">
                <p className="font-semibold text-slate-800 dark:text-slate-100">
                  “{card.exampleEn}”
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {card.exampleVi}
                </p>
              </div>

              {card.mnemonic.story && (
                <div className="mt-3 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3.5 text-xs text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                  <span className="font-bold">💡 Mẹo nhớ: </span>
                  {card.mnemonic.story}
                </div>
              )}

              {card.collocations.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {card.collocations.map((col) => (
                    <span
                      key={col}
                      className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                    >
                      {col}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <p className="mt-3 text-center text-[11px] text-slate-400">
              Chọn mức độ tự nhớ bên dưới (hoặc bấm phím 1 – 4)
            </p>
          </div>
        </div>
      </div>

      {/* Rating Controls */}
      {!flipped ? (
        <button
          onClick={handleFlip}
          className="w-full rounded-2xl bg-indigo-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-700"
        >
          Lật thẻ xem đáp án (Space)
        </button>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {(
            [
              {
                rating: 1 as Rating,
                label: '1 · Quên',
                cls: 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300',
              },
              {
                rating: 2 as Rating,
                label: '2 · Khó',
                cls: 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300',
              },
              {
                rating: 3 as Rating,
                label: '3 · Tốt',
                cls: 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300',
              },
              {
                rating: 4 as Rating,
                label: '4 · Dễ',
                cls: 'border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100 dark:border-cyan-900 dark:bg-cyan-950/60 dark:text-cyan-300',
              },
            ] as const
          ).map((btn) => {
            const p = previews[btn.rating];
            return (
              <button
                key={btn.rating}
                onClick={() => onRate(btn.rating)}
                className={`flex flex-col items-center rounded-2xl border px-3 py-3 text-center transition active:scale-95 ${btn.cls}`}
              >
                <span className="text-sm font-extrabold">{btn.label}</span>
                <span className="mt-0.5 text-[11px] font-semibold opacity-80">
                  {p.shifted ? '🌙 ' : ''}
                  {p.label}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

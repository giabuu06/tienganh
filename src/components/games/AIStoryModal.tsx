import { useEffect, useState } from 'react';
import { BookmarkPlus, BookOpen, CheckCircle2, Loader2, Sparkles, X } from 'lucide-react';
import type { VocabCard } from '../../types/vocab';
import { useApp } from '../../context/AppContext';
import { generateAIStory, type AIStoryResult } from '../../services/gemini';
import { AudioButton } from '../common/AudioButton';

interface AIStoryModalProps {
  cards: VocabCard[];
  onDone: (bonusXp: number) => void;
}

export function AIStoryModal({ cards, onDone }: AIStoryModalProps) {
  const { settings, triggerSfx, updateCard, pushToast } = useApp();
  const [loading, setLoading] = useState(true);
  const [story, setStory] = useState<AIStoryResult | null>(null);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [showVi, setShowVi] = useState(false);
  const [inspectedWord, setInspectedWord] = useState<{
    word: string;
    card?: VocabCard;
  } | null>(null);

  useEffect(() => {
    let active = true;
    generateAIStory({ cards: cards.slice(0, 5), apiKey: settings.geminiApiKey })
      .then((res) => {
        if (!active) return;
        setStory(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cards, settings.geminiApiKey]);

  const handleSelectOption = (idx: number) => {
    if (selectedOption !== null || !story) return;
    setSelectedOption(idx);
    triggerSfx(idx === story.correctIndex ? 'correct' : 'wrong');
  };

  const findCardForToken = (token: string): VocabCard | undefined => {
    const clean = token.toLowerCase().trim();
    return cards.find(
      (c) =>
        c.word.toLowerCase() === clean ||
        clean.startsWith(c.word.toLowerCase().slice(0, Math.max(4, c.word.length - 2)))
    );
  };

  const handleSaveSentenceAsExample = async (card: VocabCard) => {
    if (!story) return;
    const plainStory = story.storyEn.replace(/\*\*/g, '');
    const sentences = plainStory.match(/[^.!?]+[.!?]+/g) ?? [plainStory];
    const matchingSentence =
      sentences.find((s) => s.toLowerCase().includes(card.word.toLowerCase()))?.trim() ??
      sentences[0]?.trim();

    if (!matchingSentence) return;
    await updateCard({
      ...card,
      exampleEn: matchingSentence,
    });
    pushToast({
      title: `Đã lưu ví dụ mới cho "${card.word}"!`,
      message: matchingSentence,
      icon: '📌',
    });
    setInspectedWord(null);
  };

  if (loading) {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-12 text-center shadow-lg dark:border-slate-800 dark:bg-slate-900">
        <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
        <h3 className="mt-4 text-lg font-extrabold">AI Story đang dệt 5 từ vừa ôn...</h3>
        <p className="mt-1 text-xs text-slate-500">
          Biến từ vựng rời rạc thành câu chuyện ngữ cảnh dễ nhớ.
        </p>
      </div>
    );
  }

  if (!story) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl bg-white p-8 text-center dark:bg-slate-900">
        <button
          onClick={() => onDone(0)}
          className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-bold text-white"
        >
          Sang tổng kết phiên
        </button>
      </div>
    );
  }

  const renderHighlightedStory = (text: string) => {
    const parts = text.split(/(\*\*.*?\*\*)/g);
    return parts.map((p, idx) => {
      if (p.startsWith('**') && p.endsWith('**')) {
        const word = p.slice(2, -2);
        const matchedCard = findCardForToken(word);
        return (
          <button
            type="button"
            key={idx}
            onClick={() => setInspectedWord({ word, card: matchedCard })}
            className="mx-0.5 cursor-pointer rounded-md bg-indigo-100 px-1.5 py-0.5 font-bold text-indigo-800 underline decoration-indigo-400/60 decoration-dashed underline-offset-4 transition hover:bg-indigo-200 dark:bg-indigo-950 dark:text-indigo-200 dark:hover:bg-indigo-900"
            title="Chạm để xem nghĩa, nghe phát âm & lưu ví dụ"
          >
            {word}
          </button>
        );
      }
      return <span key={idx}>{p}</span>;
    });
  };

  const isCorrect = selectedOption === story.correctIndex;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="rounded-3xl border border-indigo-200 bg-white p-6 shadow-xl md:p-8 dark:border-indigo-900 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <BookOpen className="h-3.5 w-3.5" />
            Lv 5 · AI Story Finale
          </span>
          <AudioButton
            text={story.storyEn.replace(/\*\*/g, '')}
            size="sm"
            label="Nghe cả truyện"
          />
        </div>

        <h3 className="mt-4 text-xl font-extrabold text-slate-900 dark:text-white">
          {story.title}
        </h3>
        <p className="mt-1 text-[11px] text-slate-400">
          Mẹo: Chạm vào các từ in đậm màu xanh để xem nhanh nghĩa &amp; lưu làm ví dụ mới.
        </p>

        <div className="mt-3 rounded-2xl bg-slate-50 p-5 text-base leading-relaxed text-slate-800 dark:bg-slate-950 dark:text-slate-100">
          {renderHighlightedStory(story.storyEn)}
        </div>

        {inspectedWord && (
          <div className="mt-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs dark:border-indigo-800 dark:bg-indigo-950/50">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-extrabold text-indigo-900 dark:text-indigo-100">
                    {inspectedWord.card?.word || inspectedWord.word}
                  </span>
                  {inspectedWord.card?.ipaUS && (
                    <span className="font-mono text-slate-500">{inspectedWord.card.ipaUS}</span>
                  )}
                </div>
                <p className="mt-1 font-bold text-indigo-700 dark:text-indigo-300">
                  {inspectedWord.card?.meaningVi || 'Từ vựng trong truyện'}
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <AudioButton
                  text={inspectedWord.card?.word || inspectedWord.word}
                  size="sm"
                  label="Nghe"
                />
                <button
                  onClick={() => setInspectedWord(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/60"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {inspectedWord.card && (
              <button
                onClick={() => handleSaveSentenceAsExample(inspectedWord.card!)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 font-bold text-indigo-700 shadow-xs hover:bg-indigo-100 dark:bg-slate-900 dark:text-indigo-300"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                Lưu câu trong truyện làm ví dụ mới cho thẻ
              </button>
            )}
          </div>
        )}

        <div className="mt-3 flex justify-end">
          <button
            onClick={() => setShowVi((v) => !v)}
            className="text-xs font-bold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            {showVi ? 'Ẩn bản dịch tiếng Việt' : 'Xem bản dịch tiếng Việt'}
          </button>
        </div>

        {showVi && (
          <div className="mt-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
            {story.storyVi}
          </div>
        )}

        {/* Quick comprehension question */}
        <div className="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800">
          <p className="text-sm font-extrabold text-slate-900 dark:text-white">
            ❓ Câu hỏi đọc hiểu: {story.question}
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {story.options.map((opt, idx) => {
              const chosen = selectedOption === idx;
              const right = idx === story.correctIndex;
              let cls =
                'border-slate-200 bg-slate-50 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-950';
              if (selectedOption !== null) {
                if (right) {
                  cls =
                    'border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200';
                } else if (chosen) {
                  cls =
                    'border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-950/60 dark:text-rose-200';
                }
              }

              return (
                <button
                  key={idx}
                  disabled={selectedOption !== null}
                  onClick={() => handleSelectOption(idx)}
                  className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${cls}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {selectedOption !== null && (
            <div className="mt-3 rounded-xl bg-indigo-50 p-3 text-xs text-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-200">
              <p className="font-bold">
                {isCorrect ? '✨ Chính xác! +25 XP' : 'Chưa đúng rồi!'}
              </p>
              <p className="mt-0.5">{story.explanationVi}</p>
            </div>
          )}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={() => onDone(isCorrect ? 25 : 10)}
            className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 hover:bg-indigo-700"
          >
            {selectedOption !== null ? (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Hoàn thành &amp; Mở Rương Thưởng
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Sang Tổng kết phiên
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

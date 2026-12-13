import { useMemo, useState } from 'react';
import { BookOpen, Flame, X } from 'lucide-react';
import { useApp, type ActiveSessionConfig } from '../../context/AppContext';
import type { Rating, SessionCardOutcome, VocabCard } from '../../types/vocab';
import { SmartFlashcard } from '../games/SmartFlashcard';
import { SpeedMatchGame } from '../games/SpeedMatchGame';
import { ClozeGame } from '../games/ClozeGame';
import { DictationGame } from '../games/DictationGame';
import { SentenceProductionGame } from '../games/SentenceProductionGame';
import { AIStoryModal } from '../games/AIStoryModal';
import { SessionSummary } from './SessionSummary';

interface SessionRunnerProps {
  session: ActiveSessionConfig;
  onClose: () => void;
}

export function SessionRunner({ session, onClose }: SessionRunnerProps) {
  const { recordReview, triggerSfx } = useApp();

  const [index, setIndex] = useState(0);
  const [stage, setStage] = useState<'playing' | 'story_prompt' | 'story' | 'summary'>('playing');
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [totalXp, setTotalXp] = useState(0);
  const [storyBonusXp, setStoryBonusXp] = useState(0);
  const [outcomes, setOutcomes] = useState<SessionCardOutcome[]>([]);

  const reviewedCardsUnique = useMemo(() => {
    const map = new Map<string, VocabCard>();
    for (const item of session.items) {
      if (item.kind === 'single') {
        map.set(item.card.id, item.card);
      } else {
        for (const c of item.cards) map.set(c.id, c);
      }
    }
    return Array.from(map.values());
  }, [session.items]);

  const currentItem = session.items[index];

  const advanceOrFinish = () => {
    if (index + 1 < session.items.length) {
      setIndex((i) => i + 1);
    } else if (reviewedCardsUnique.length >= 3) {
      setStage('story_prompt');
    } else {
      setStage('summary');
    }
  };

  const handleSingleRate = async (card: VocabCard, mode: SessionCardOutcome['mode'], rating: Rating) => {
    const nextCombo = rating >= 2 ? combo + 1 : 0;
    const nextBest = Math.max(bestCombo, nextCombo);
    setCombo(nextCombo);
    setBestCombo(nextBest);

    if (nextCombo > 0 && nextCombo % 3 === 0) {
      triggerSfx('combo');
    }

    const res = await recordReview(card.id, rating, nextCombo);
    const xpEarned = res?.xpEarned ?? 0;
    setTotalXp((x) => x + xpEarned);

    setOutcomes((prev) => [
      ...prev,
      {
        cardId: card.id,
        word: card.word,
        rating,
        prevLevel: card.masteryLevel,
        nextLevel: res?.updatedCard.masteryLevel ?? card.masteryLevel,
        xpEarned,
        mode,
      },
    ]);

    advanceOrFinish();
  };

  const handleSpeedMatchComplete = async (results: { cardId: string; rating: Rating }[]) => {
    const prevLevelById = new Map<string, VocabCard['masteryLevel']>();
    if (currentItem?.kind === 'speed_match') {
      for (const c of [...currentItem.cards, ...currentItem.distractors]) {
        prevLevelById.set(c.id, c.masteryLevel);
      }
    }

    let localCombo = combo;
    let localBest = bestCombo;
    let earnedBatchXp = 0;
    const batchOutcomes: SessionCardOutcome[] = [];

    for (const r of results) {
      localCombo = r.rating >= 2 ? localCombo + 1 : 0;
      localBest = Math.max(localBest, localCombo);
      const prevLv = prevLevelById.get(r.cardId);
      const res = await recordReview(r.cardId, r.rating, localCombo);
      if (res) {
        earnedBatchXp += res.xpEarned;
        batchOutcomes.push({
          cardId: r.cardId,
          word: res.updatedCard.word,
          rating: r.rating,
          prevLevel: prevLv ?? res.updatedCard.masteryLevel,
          nextLevel: res.updatedCard.masteryLevel,
          xpEarned: res.xpEarned,
          mode: 'speed_match',
        });
      }
    }

    setCombo(localCombo);
    setBestCombo(localBest);
    setTotalXp((x) => x + earnedBatchXp);
    setOutcomes((prev) => [...prev, ...batchOutcomes]);
    advanceOrFinish();
  };

  const progressPct = Math.round(
    ((stage === 'playing' ? index : session.items.length) / Math.max(1, session.items.length)) * 100
  );

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-5 dark:bg-[#090d16]">
      {/* Session Top Bar */}
      <div className="mx-auto mb-6 flex max-w-3xl items-center gap-4">
        <button
          onClick={onClose}
          className="rounded-xl border border-slate-200 bg-white p-2 text-slate-500 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900"
          title="Thoát phiên ôn"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex-1">
          <div className="mb-1 flex items-center justify-between text-xs font-bold">
            <span className="truncate text-slate-700 dark:text-slate-200">{session.title}</span>
            <span className="font-mono text-slate-500">
              {Math.min(index + 1, session.items.length)}/{session.items.length}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                session.isRescue ? 'bg-rose-500' : 'bg-indigo-600'
              }`}
              style={{ width: `${Math.max(5, progressPct)}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-extrabold text-orange-700 dark:border-orange-900 dark:bg-orange-950/60 dark:text-orange-300">
          <Flame className="h-4 w-4 fill-orange-500 text-orange-500" />
          <span>{combo}x</span>
        </div>
      </div>

      {/* Stage Content */}
      {stage === 'playing' && currentItem && (
        <div>
          {currentItem.kind === 'speed_match' ? (
            <SpeedMatchGame
              primaryCards={currentItem.cards}
              distractors={currentItem.distractors}
              onComplete={handleSpeedMatchComplete}
            />
          ) : currentItem.mode === 'flashcard' ? (
            <SmartFlashcard
              card={currentItem.card}
              onRate={(r) => handleSingleRate(currentItem.card, 'flashcard', r)}
            />
          ) : currentItem.mode === 'cloze' ? (
            <ClozeGame
              card={currentItem.card}
              onRate={(r) => handleSingleRate(currentItem.card, 'cloze', r)}
            />
          ) : currentItem.mode === 'dictation' ? (
            <DictationGame
              card={currentItem.card}
              onRate={(r) => handleSingleRate(currentItem.card, 'dictation', r)}
            />
          ) : (
            <SentenceProductionGame
              card={currentItem.card}
              onRate={(r) => handleSingleRate(currentItem.card, 'sentence', r)}
            />
          )}
        </div>
      )}

      {stage === 'story_prompt' && (
        <div className="mx-auto max-w-lg rounded-3xl border border-indigo-200 bg-white p-7 text-center shadow-xl dark:border-indigo-900 dark:bg-slate-900">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
            <BookOpen className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-xl font-extrabold">Vòng thưởng Lv 5 · AI Story!</h3>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Bạn vừa ôn {reviewedCardsUnique.length} từ. Muốn AI dệt 5 từ vừa học thành một đoạn
            truyện ngắn song ngữ để chuyển thành trí nhớ chủ động không?
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              onClick={() => setStage('summary')}
              className="flex-1 rounded-2xl border border-slate-200 px-4 py-3 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              Bỏ qua, xem tổng kết
            </button>
            <button
              onClick={() => setStage('story')}
              className="flex-1 rounded-2xl bg-indigo-600 px-4 py-3 text-xs font-bold text-white shadow-lg shadow-indigo-500/25 hover:bg-indigo-700"
            >
              Đọc truyện AI ngay ✨
            </button>
          </div>
        </div>
      )}

      {stage === 'story' && (
        <AIStoryModal
          cards={reviewedCardsUnique}
          onDone={(bonus) => {
            setStoryBonusXp(bonus);
            setStage('summary');
          }}
        />
      )}

      {stage === 'summary' && (
        <SessionSummary
          outcomes={outcomes}
          totalXp={totalXp}
          bestCombo={bestCombo}
          storyBonusXp={storyBonusXp}
          onExit={onClose}
        />
      )}
    </div>
  );
}

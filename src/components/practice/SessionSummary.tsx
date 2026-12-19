import { useState } from 'react';
import { Award, Gift, Sparkles, TrendingUp } from 'lucide-react';
import type { ChestReward, SessionCardOutcome } from '../../types/vocab';
import { useApp } from '../../context/AppContext';
import { rollChestReward } from '../../engine/gamification';
import { ConfettiBurst } from '../common/ConfettiBurst';
import { StudyMascot } from '../common/StudyMascot';

interface SessionSummaryProps {
  outcomes: SessionCardOutcome[];
  totalXp: number;
  bestCombo: number;
  storyBonusXp: number;
  onExit: () => void;
}

export function SessionSummary({
  outcomes,
  totalXp,
  bestCombo,
  storyBonusXp,
  onExit,
}: SessionSummaryProps) {
  const { claimChestReward, triggerSfx } = useApp();
  const [chestState, setChestState] = useState<'closed' | 'opened'>('closed');
  const [reward, setReward] = useState<ChestReward | null>(null);
  const [confettiKey, setConfettiKey] = useState(1);

  const correctCount = outcomes.filter((o) => o.rating >= 2).length;
  const leveledUp = outcomes.filter((o) => o.nextLevel > o.prevLevel);
  const dropped = outcomes.filter((o) => o.rating === 1);

  const handleOpenChest = async () => {
    if (chestState === 'opened') return;
    triggerSfx('chest');
    setConfettiKey(Date.now());
    const rolled = rollChestReward();
    setReward(rolled);
    setChestState('opened');
    await claimChestReward(rolled);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <ConfettiBurst triggerKey={confettiKey} intensity="celebration" />
      <div className="animate-card-in rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-xl md:p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex justify-center">
          <StudyMascot mood="celebrate" size={76} />
        </div>
        <h2 className="mt-4 text-2xl font-extrabold">Hoàn thành phiên ôn tập!</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Bạn đã ôn {outcomes.length} lượt từ vựng với độ chính xác{' '}
          {outcomes.length > 0 ? Math.round((correctCount / outcomes.length) * 100) : 100}%.
        </p>

        <div className="mt-6 grid grid-cols-3 gap-3">
          <div className="rounded-2xl bg-indigo-50 p-4 dark:bg-indigo-950/50">
            <p className="text-xs font-bold text-indigo-600 dark:text-indigo-300">XP nhận được</p>
            <p className="mt-1 text-2xl font-extrabold text-indigo-700 dark:text-indigo-200">
              +{totalXp + storyBonusXp + (reward?.type === 'xp_bonus' ? reward.amount : 0)}
            </p>
          </div>
          <div className="rounded-2xl bg-amber-50 p-4 dark:bg-amber-950/50">
            <p className="text-xs font-bold text-amber-700 dark:text-amber-300">Combo cao nhất</p>
            <p className="mt-1 text-2xl font-extrabold text-amber-800 dark:text-amber-200">
              {bestCombo}x
            </p>
          </div>
          <div className="rounded-2xl bg-emerald-50 p-4 dark:bg-emerald-950/50">
            <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">Thăng cấp</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-800 dark:text-emerald-200">
              {leveledUp.length} từ
            </p>
          </div>
        </div>

        {/* Variable Reward Chest */}
        <div className="mt-6 rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 p-5 dark:border-amber-900/60 dark:from-amber-950/40 dark:to-orange-950/30">
          {chestState === 'closed' ? (
            <div className="flex flex-col items-center gap-3">
              <div className="relative flex h-24 w-24 items-center justify-center">
                <div
                  className="animate-spin-slow absolute inset-0 rounded-full opacity-70"
                  style={{
                    background:
                      'conic-gradient(from 0deg, rgba(251,191,36,0.55), transparent 28%, rgba(249,115,22,0.45) 55%, transparent 80%, rgba(251,191,36,0.55))',
                  }}
                />
                <button
                  onClick={handleOpenChest}
                  className="animate-chest relative z-10 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg shadow-amber-500/30"
                >
                  <Gift className="h-8 w-8" />
                </button>
              </div>
              <div>
                <p className="text-sm font-extrabold text-amber-950 dark:text-amber-100">
                  Rương Phần Thưởng Biến Thiên đã sẵn sàng!
                </p>
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  Chạm vào rương để nhận XP thưởng hoặc Khiên bảo vệ Streak.
                </p>
              </div>
              <button
                onClick={handleOpenChest}
                className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-extrabold text-white shadow hover:bg-amber-600"
              >
                Mở Rương Ngay ✨
              </button>
            </div>
          ) : (
            reward && (
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-3 py-1 text-xs font-bold text-white">
                  <Sparkles className="h-3.5 w-3.5" />
                  Đã mở Rương!
                </div>
                <h4 className="text-lg font-extrabold text-amber-950 dark:text-amber-100">
                  {reward.title}
                </h4>
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  {reward.description}
                </p>
              </div>
            )
          )}
        </div>

        {/* Word transitions */}
        {(leveledUp.length > 0 || dropped.length > 0) && (
          <div className="mt-6 space-y-2 text-left text-xs">
            {leveledUp.length > 0 && (
              <div className="rounded-2xl bg-emerald-50/70 p-3.5 dark:bg-emerald-950/30">
                <p className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
                  <TrendingUp className="h-4 w-4" />
                  Từ vừa thăng cấp bài tập:
                </p>
                <p className="mt-1 text-slate-700 dark:text-slate-200">
                  {leveledUp.map((o) => `${o.word} (Lv ${o.prevLevel} → Lv ${o.nextLevel})`).join(', ')}
                </p>
              </div>
            )}
            {dropped.length > 0 && (
              <div className="rounded-2xl bg-rose-50/70 p-3.5 dark:bg-rose-950/30">
                <p className="flex items-center gap-1.5 font-bold text-rose-700 dark:text-rose-300">
                  <Award className="h-4 w-4" />
                  Từ tụt về Hộp 1 (10 phút) để củng cố lại:
                </p>
                <p className="mt-1 text-slate-700 dark:text-slate-200">
                  {dropped.map((o) => o.word).join(', ')}
                </p>
              </div>
            )}
          </div>
        )}

        <button
          onClick={onExit}
          className="mt-6 w-full rounded-2xl bg-indigo-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 hover:bg-indigo-700"
        >
          Quay về Bảng điều khiển
        </button>
      </div>
    </div>
  );
}

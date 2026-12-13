import { useMemo, useState } from 'react';
import { AlertCircle, Award, Calendar, Loader2, Sparkles, TrendingUp } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { BADGE_CATALOG, getLocalDateString } from '../../engine/gamification';
import { regenerateMnemonicForLeech } from '../../services/gemini';
import { LevelBadge } from '../common/LevelBadge';

export function AnalyticsPanel() {
  const { cards, profile, settings, updateCard, pushToast } = useApp();
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);

  // 12-week (84 days) Heatmap grid
  const heatmapWeeks = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const totalDays = 84;
    const days: { dateStr: string; count: number; label: string }[] = [];

    for (let i = totalDays - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dateStr = getLocalDateString(d);
      days.push({
        dateStr,
        count: profile.dailyReviewCounts[dateStr] ?? 0,
        label: d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }),
      });
    }

    const weeks: typeof days[] = [];
    for (let i = 0; i < days.length; i += 7) {
      weeks.push(days.slice(i, i + 7));
    }
    return weeks;
  }, [profile.dailyReviewCounts]);

  // 7-day Review Forecast
  const forecast = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const DAY = 24 * 3600 * 1000;

    const buckets = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(startOfToday.getTime() + i * DAY);
      return {
        label: i === 0 ? 'Hôm nay' : i === 1 ? 'Ngày mai' : d.toLocaleDateString('vi-VN', { weekday: 'short' }),
        count: 0,
      };
    });

    for (const c of cards) {
      if (c.srs.phase === 'new') {
        buckets[0].count += 1;
        continue;
      }
      const dueDate = new Date(c.srs.nextReviewAt);
      dueDate.setHours(0, 0, 0, 0);
      const diffDays = Math.floor((dueDate.getTime() - startOfToday.getTime()) / DAY);
      if (diffDays <= 0) {
        buckets[0].count += 1;
      } else if (diffDays < 7) {
        buckets[diffDays].count += 1;
      }
    }

    const maxCount = Math.max(1, ...buckets.map((b) => b.count));
    return { buckets, maxCount };
  }, [cards]);

  // Leech words (lapses >= 3)
  const leechCards = useMemo(
    () =>
      cards
        .filter((c) => c.srs.lapses >= 3)
        .sort((a, b) => b.srs.lapses - a.srs.lapses),
    [cards]
  );

  const handleRegenerateMnemonic = async (cardId: string) => {
    const card = cards.find((c) => c.id === cardId);
    if (!card) return;
    setRegeneratingId(cardId);
    try {
      const fresh = await regenerateMnemonicForLeech({
        card,
        apiKey: settings.geminiApiKey,
      });
      await updateCard({ ...card, mnemonic: fresh });
      pushToast({
        title: `Đã đổi Mẹo nhớ mới cho "${card.word}"!`,
        message: fresh.story,
        icon: '💡',
      });
    } catch (err) {
      pushToast({
        title: 'Chưa thể đổi mẹo nhớ',
        message: err instanceof Error ? err.message : 'Kiểm tra lại Gemini API Key.',
        icon: '⚠️',
      });
    } finally {
      setRegeneratingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Study Heatmap */}
        <div className="rounded-3xl border border-slate-200 bg-white p-5 md:p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-emerald-500" />
              <h3 className="text-base font-bold">Bản đồ nhiệt học tập (12 tuần)</h3>
            </div>
            <span className="text-xs text-slate-400">Tổng {profile.totalReviews} lượt</span>
          </div>

          <div className="mt-4 flex gap-1.5 overflow-x-auto pb-2">
            {heatmapWeeks.map((week, wIdx) => (
              <div key={wIdx} className="flex flex-col gap-1.5">
                {week.map((day) => {
                  const color =
                    day.count === 0
                      ? 'bg-slate-100 dark:bg-slate-800'
                      : day.count < 5
                      ? 'bg-emerald-200 dark:bg-emerald-900'
                      : day.count < 15
                      ? 'bg-emerald-400 dark:bg-emerald-700'
                      : 'bg-emerald-600 dark:bg-emerald-500';
                  return (
                    <div
                      key={day.dateStr}
                      title={`${day.label}: ${day.count} lượt ôn`}
                      className={`h-4 w-4 rounded-sm transition ${color}`}
                    />
                  );
                })}
              </div>
            ))}
          </div>

          <div className="mt-2 flex items-center justify-end gap-1.5 text-[11px] text-slate-400">
            <span>Ít</span>
            <span className="h-3 w-3 rounded-xs bg-slate-100 dark:bg-slate-800" />
            <span className="h-3 w-3 rounded-xs bg-emerald-200 dark:bg-emerald-900" />
            <span className="h-3 w-3 rounded-xs bg-emerald-400 dark:bg-emerald-700" />
            <span className="h-3 w-3 rounded-xs bg-emerald-600 dark:bg-emerald-500" />
            <span>Nhiều</span>
          </div>
        </div>

        {/* 7-day Forecast */}
        <div className="rounded-3xl border border-slate-200 bg-white p-5 md:p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-indigo-500" />
              <h3 className="text-base font-bold">Dự báo lịch ôn 7 ngày tới</h3>
            </div>
            <span className="text-xs text-slate-400">Đã tính Sleep-aware</span>
          </div>

          <div className="mt-5 flex h-36 items-end justify-between gap-2">
            {forecast.buckets.map((b) => {
              const heightPct = Math.round((b.count / forecast.maxCount) * 100);
              return (
                <div key={b.label} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200">
                    {b.count}
                  </span>
                  <div className="flex h-24 w-full items-end rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                    <div
                      className="w-full rounded-lg bg-indigo-500 transition-all duration-500"
                      style={{ height: `${Math.max(b.count > 0 ? 12 : 0, heightPct)}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500">{b.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Leech Words */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 md:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-rose-500" />
            <h3 className="text-base font-bold">
              Từ cứng đầu — Leech ({leechCards.length})
            </h3>
          </div>
          <span className="text-xs text-slate-500">
            Các từ bị bấm &quot;Quên&quot; từ 3 lần trở lên cần mẹo nhớ mới
          </span>
        </div>

        {leechCards.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-slate-50 p-4 text-xs text-slate-500 dark:bg-slate-950">
            Tuyệt vời! Bạn chưa có từ cứng đầu nào quên ≥ 3 lần.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {leechCards.map((c) => (
              <div
                key={c.id}
                className="flex flex-col justify-between rounded-2xl border border-rose-200 bg-rose-50/40 p-4 dark:border-rose-900/50 dark:bg-rose-950/20"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-base font-extrabold">{c.word}</span>
                      <LevelBadge level={c.masteryLevel} compact />
                    </div>
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                      Quên {c.srs.lapses} lần
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                    {c.meaningVi}
                  </p>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                    💡 Mẹo hiện tại: {c.mnemonic.story || 'Chưa có'}
                  </p>
                </div>

                <button
                  disabled={regeneratingId === c.id}
                  onClick={() => handleRegenerateMnemonic(c.id)}
                  className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {regeneratingId === c.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  AI viết lại Mẹo nhớ mới
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Badges Showcase */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 md:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-purple-500" />
          <h3 className="text-base font-bold">
            Bộ sưu tập Huy hiệu ({Object.keys(profile.unlockedBadges).length}/
            {BADGE_CATALOG.length})
          </h3>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {BADGE_CATALOG.map((b) => {
            const unlocked = Boolean(profile.unlockedBadges[b.id]);
            return (
              <div
                key={b.id}
                className={`rounded-2xl border p-3.5 transition ${
                  unlocked
                    ? 'border-indigo-200 bg-indigo-50/50 dark:border-indigo-900 dark:bg-indigo-950/30'
                    : 'border-slate-200 bg-slate-50/50 opacity-55 grayscale dark:border-slate-800 dark:bg-slate-950'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-2xl">{b.icon}</span>
                  <p className="text-xs font-extrabold">{b.title}</p>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                  {b.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

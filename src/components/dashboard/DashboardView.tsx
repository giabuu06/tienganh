import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  BookMarked,
  Brain,
  Database,
  Headphones,
  HeartPulse,
  KeyRound,
  Lightbulb,
  Play,
  Plus,
  Sparkles,
  Target,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { buildSmartMixedSession } from '../../engine/interleaving';
import { MASTERY_META } from '../../engine/mastery';
import { BADGE_CATALOG, getLocalDateString } from '../../engine/gamification';
import { isInSleepWindow } from '../../engine/srs';
import type { MasteryLevel, VocabCard } from '../../types/vocab';
import { MemoryBar } from '../common/MemoryBar';
import { LevelBadge } from '../common/LevelBadge';
import { AudioButton } from '../common/AudioButton';
import { ConfettiBurst } from '../common/ConfettiBurst';
import { CountUp } from '../common/CountUp';
import { StudyMascot, type MascotMood } from '../common/StudyMascot';
import { AnalyticsPanel } from './AnalyticsPanel';

export function DashboardView() {
  const {
    nowMs,
    decks,
    cards,
    dueCards,
    criticalCards,
    todayReviewCount,
    getCardHealth,
    startSession,
    setActiveTab,
    setHandsFreeOpen,
    loadSampleData,
    settings,
    profile,
  } = useApp();

  const [subTab, setSubTab] = useState<'overview' | 'analytics'>('overview');
  const [previewCard, setPreviewCard] = useState<VocabCard | null>(null);
  const [goalConfettiKey, setGoalConfettiKey] = useState(0);

  const hasGeminiKey = Boolean(
    settings.geminiApiKey.trim() || import.meta.env.VITE_GEMINI_API_KEY
  );

  const dailyGoal = Math.max(1, settings.dailyGoal || 20);
  const dailyPct = Math.min(100, Math.round((todayReviewCount / dailyGoal) * 100));
  const leechCount = cards.filter((c) => c.srs.lapses >= 3).length;
  const isSleeping = settings.sleep.enabled && isInSleepWindow(nowMs, settings.sleep);

  const mascotMood: MascotMood = isSleeping
    ? 'sleepy'
    : dailyPct >= 100
    ? 'celebrate'
    : criticalCards.length > 0
    ? 'urgent'
    : 'happy';

  const mascotMessage = isSleeping
    ? 'Đang trong khung giờ ngủ Sleep-aware — thanh máu trí nhớ đã được đóng băng an toàn.'
    : dailyPct >= 100
    ? 'Tuyệt vời! Bạn đã hoàn thành 100% mục tiêu hôm nay. Giữ vững phong độ nhé!'
    : criticalCards.length > 0
    ? `Có ${criticalCards.length} từ đang sắp quên (<30% máu). Bấm vào từng từ để xem nhanh hoặc giải cứu ngay!`
    : dueCards.length > 0
    ? `Bạn có ${dueCards.length} từ đến hạn ôn. Một phiên 3 phút sẽ giúp trí nhớ bền vững hơn!`
    : 'Kho từ đang khỏe mạnh! Nạp thêm từ mới hoặc nghe thụ động để duy trì phản xạ.';

  useEffect(() => {
    if (dailyPct < 100) return;
    const todayKey = `studyplus-goal-confetti-${getLocalDateString(new Date(nowMs))}`;
    try {
      if (!sessionStorage.getItem(todayKey)) {
        sessionStorage.setItem(todayKey, '1');
        setGoalConfettiKey(Date.now());
      }
    } catch {
      // ignore storage errors
    }
  }, [dailyPct, nowMs]);

  const startSmartDueSession = () => {
    const pool = dueCards.length > 0 ? dueCards : cards.slice(0, 8);
    if (pool.length === 0) return;
    const items = buildSmartMixedSession(pool, cards);
    startSession({
      title: dueCards.length > 0 ? 'Phiên Ôn Tập Thông Minh (Đến hạn)' : 'Ôn Luyện Tổng Hợp',
      items,
    });
  };

  const startRescueSession = () => {
    if (criticalCards.length === 0) return;
    const items = buildSmartMixedSession(criticalCards, cards);
    startSession({
      title: `Cứu Từ Sắp Quên (${criticalCards.length} từ <30% máu)`,
      items,
      isRescue: true,
    });
  };

  const levelCounts = ([1, 2, 3, 4, 5] as MasteryLevel[]).map((lv) => ({
    level: lv,
    meta: MASTERY_META[lv],
    count: cards.filter((c) => c.masteryLevel === lv).length,
  }));

  const unlockedCount = Object.keys(profile.unlockedBadges).length;
  const accuracyPct =
    profile.totalReviews > 0 ? Math.round((profile.totalCorrect / profile.totalReviews) * 100) : 0;

  return (
    <div className="space-y-6">
      <ConfettiBurst triggerKey={goalConfettiKey} intensity="celebration" />

      {/* Top Bar: Sub-tabs + Daily Goal Ring + Hands-free */}
      <div className="animate-fade-up flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          <button
            onClick={() => setSubTab('overview')}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              subTab === 'overview'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Tổng quan
          </button>
          <button
            onClick={() => setSubTab('analytics')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
              subTab === 'analytics'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Thống kê &amp; Từ khó
            {leechCount > 0 && (
              <span className="rounded-full bg-rose-500 px-1.5 py-0.2 text-[10px] text-white">
                {leechCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Daily Goal Pill */}
          <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 dark:border-slate-800 dark:bg-slate-900">
            <div className="relative flex h-8 w-8 items-center justify-center">
              <svg className="h-8 w-8 -rotate-90" viewBox="0 0 36 36">
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  className="text-slate-200 dark:text-slate-800"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  strokeDasharray="88"
                  strokeDashoffset={88 - (88 * dailyPct) / 100}
                  strokeLinecap="round"
                  className={dailyPct >= 100 ? 'text-emerald-500' : 'text-indigo-600'}
                />
              </svg>
              <Target className="absolute h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div className="text-xs">
              <p className="font-bold text-slate-800 dark:text-slate-100">
                Mục tiêu ngày: {todayReviewCount}/{dailyGoal}
              </p>
              <p className="text-[11px] text-slate-500">
                {dailyPct >= 100 ? 'Đã đạt mục tiêu hôm nay!' : `Còn ${dailyGoal - todayReviewCount} lượt nữa`}
              </p>
            </div>
          </div>

          {cards.length > 0 && (
            <button
              onClick={() => setHandsFreeOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-cyan-200 bg-cyan-50 px-3.5 py-2.5 text-xs font-bold text-cyan-800 transition hover:bg-cyan-100 dark:border-cyan-900/60 dark:bg-cyan-950/40 dark:text-cyan-300"
            >
              <Headphones className="h-4 w-4" />
              Nghe thụ động
            </button>
          )}
        </div>
      </div>

      {subTab === 'analytics' ? (
        <div className="animate-fade-up">
          <AnalyticsPanel />
        </div>
      ) : (
        <>
          {/* Living Mascot Greeting Strip */}
          {cards.length > 0 && (
            <div className="animate-fade-up stagger-1 vp-glass flex items-center gap-4 rounded-3xl border border-slate-200/80 px-5 py-3.5 shadow-sm dark:border-slate-800/80">
              <StudyMascot mood={mascotMood} size={56} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Pulse Buddy
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                      isSleeping
                        ? 'bg-violet-100 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300'
                        : dailyPct >= 100
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                        : criticalCards.length > 0
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                        : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                    }`}
                  >
                    {isSleeping
                      ? 'Sleep-aware'
                      : dailyPct >= 100
                      ? 'Goal 100%'
                      : criticalCards.length > 0
                      ? 'Cần cứu từ'
                      : 'Sẵn sàng'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {mascotMessage}
                </p>
              </div>
            </div>
          )}

          {/* Onboarding Banner if empty */}
          {cards.length === 0 && (
            <div className="animate-fade-up stagger-1 relative overflow-hidden rounded-3xl border border-indigo-200 bg-gradient-to-br from-indigo-600 via-indigo-700 to-cyan-600 p-6 text-white shadow-xl md:p-8 dark:border-indigo-800">
              <div className="relative z-10 max-w-2xl space-y-4">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold backdrop-blur">
                  <Sparkles className="h-3.5 w-3.5" />
                  Sẵn sàng trải nghiệm ngay
                </div>
                <h2 className="text-2xl font-extrabold tracking-tight md:text-3xl">
                  Chào mừng đến với StudyPlus!
                </h2>
                <p className="text-sm leading-relaxed text-indigo-100 md:text-base">
                  Bạn chưa có từ vựng nào trong kho. Nạp ngay bộ{' '}
                  <strong className="text-white">20 từ mẫu IELTS &amp; Giao tiếp</strong> phân bổ đủ
                  Lv 1–5 và nhiều mức Máu trí nhớ (kể cả &lt;30%) để trải nghiệm đầy đủ cả 5 chế độ
                  chơi ngay lập tức, hoặc dán danh sách từ mới của riêng bạn!
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    onClick={() => loadSampleData()}
                    className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-indigo-700 shadow-md transition hover:bg-indigo-50 active:scale-95"
                  >
                    <Database className="h-4 w-4" />
                    Nạp 20 từ mẫu ngay
                  </button>
                  <button
                    onClick={() => setActiveTab('input')}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-2.5 text-sm font-bold text-white backdrop-blur transition hover:bg-white/20"
                  >
                    <Plus className="h-4 w-4" />
                    Dán từ mới với AI
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Reminder banner if Gemini key missing */}
          {!hasGeminiKey && cards.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
              <div className="flex items-center gap-2.5">
                <KeyRound className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  Chưa nhập <strong>Gemini API Key</strong> — bạn vẫn dùng được toàn bộ 5 game với bộ
                  từ hiện có. Gắn key để tự động đóng gói từ mới, OCR ảnh &amp; chấm câu AI!
                </span>
              </div>
              <button
                onClick={() => setActiveTab('settings')}
                className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-amber-700"
              >
                Cài đặt Key
              </button>
            </div>
          )}

          {/* Hero Action Cards: Rescue (<30%) + Smart Mixed Session */}
          {cards.length > 0 && (
            <div className="animate-fade-up stagger-2 grid gap-4 md:grid-cols-2">
              <div
                className={`flex flex-col justify-between rounded-3xl border p-6 shadow-sm transition ${
                  criticalCards.length > 0
                    ? 'border-rose-200 bg-gradient-to-br from-rose-50 to-orange-50 dark:border-rose-900/60 dark:from-rose-950/50 dark:to-orange-950/30'
                    : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                        criticalCards.length > 0
                          ? 'bg-rose-600 text-white shadow-sm shadow-rose-500/30'
                          : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                      }`}
                    >
                      <HeartPulse className="h-3.5 w-3.5" />
                      {criticalCards.length > 0 ? 'Báo động trí nhớ' : 'Trí nhớ khỏe mạnh'}
                    </span>
                    <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Máu &lt; 30%
                    </span>
                  </div>

                  <h3 className="mt-4 text-xl font-extrabold text-slate-900 dark:text-white">
                    {criticalCards.length > 0
                      ? `${criticalCards.length} từ đang sắp quên!`
                      : 'Không có từ nào dưới 30% máu'}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    {criticalCards.length > 0
                      ? 'Gom toàn bộ từ cạn năng lượng xuyên suốt các Deck vào một ván chơi tổng hợp.'
                      : 'Thanh máu trí nhớ sẽ tự đóng băng vào ban đêm nhờ Sleep-aware.'}
                  </p>

                  {criticalCards.length > 0 && (
                    <div className="mt-4 space-y-2">
                      {criticalCards.slice(0, 3).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setPreviewCard(c)}
                          className="flex w-full items-center justify-between gap-3 rounded-xl border border-transparent bg-white/85 px-3 py-2 text-left text-xs transition hover:border-rose-300 hover:bg-white hover:shadow-xs active:scale-[0.99] dark:bg-slate-900/80 dark:hover:border-rose-700"
                          title="Bấm để xem nhanh nghĩa, nghe phát âm & mẹo nhớ"
                        >
                          <span className="font-bold text-slate-800 dark:text-slate-100">
                            {c.word}
                          </span>
                          <MemoryBar health={getCardHealth(c)} compact />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  disabled={criticalCards.length === 0}
                  onClick={startRescueSession}
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-rose-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-rose-500/25 transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none dark:disabled:bg-slate-800"
                >
                  <AlertTriangle className="h-4 w-4" />
                  Cứu từ sắp quên ({criticalCards.length})
                </button>
              </div>

              <div className="flex flex-col justify-between rounded-3xl border border-indigo-200 bg-gradient-to-br from-indigo-600 to-violet-700 p-6 text-white shadow-lg shadow-indigo-500/20 dark:border-indigo-800">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-bold backdrop-blur">
                      <Zap className="h-3.5 w-3.5" />
                      Smart Mixed Session
                    </span>
                    <span className="font-mono text-xs text-indigo-100">Interleaving + SRS</span>
                  </div>

                  <h3 className="mt-4 text-2xl font-extrabold">
                    {dueCards.length > 0
                      ? `${dueCards.length} từ đến hạn ôn`
                      : 'Đã hoàn thành hết từ đến hạn!'}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-indigo-100">
                    Hệ thống tự trộn xen kẽ danh–động–tính, tách biệt từ dễ nhầm và tự động đổi dạng
                    bài tập từ Flashcard (Lv 1) → Speed Match (Lv 2) → Cloze (Lv 3) → Dictation (Lv 4)
                    → AI Story (Lv 5).
                  </p>
                </div>

                <div className="mt-6 flex flex-wrap gap-2.5">
                  <button
                    onClick={startSmartDueSession}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-bold text-indigo-700 shadow-md transition hover:bg-indigo-50 active:scale-95"
                  >
                    {dueCards.length > 0 ? 'Bắt đầu phiên ôn ngay' : 'Ôn luyện thêm 8 từ'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => setActiveTab('input')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/25 bg-white/10 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/20"
                  >
                    <Plus className="h-4 w-4" />
                    Nạp từ
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Metrics Row */}
          <div className="animate-fade-up stagger-3 grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="vp-glass rounded-2xl border border-slate-200/80 p-4 transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800/80">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <BookMarked className="h-4 w-4 text-indigo-500" />
                Tổng kho từ
              </div>
              <p className="mt-2 text-2xl font-extrabold">
                <CountUp value={cards.length} />
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {decks.length} bộ từ (Decks)
              </p>
            </div>

            <div className="vp-glass rounded-2xl border border-slate-200/80 p-4 transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800/80">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <Brain className="h-4 w-4 text-emerald-500" />
                Độ chính xác
              </div>
              <p className="mt-2 text-2xl font-extrabold">
                {profile.totalReviews > 0 ? <CountUp value={accuracyPct} suffix="%" /> : '—'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {profile.totalReviews} lượt ôn tập
              </p>
            </div>

            <div className="vp-glass rounded-2xl border border-slate-200/80 p-4 transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800/80">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <Zap className="h-4 w-4 text-amber-500" />
                Combo kỷ lục
              </div>
              <p className="mt-2 text-2xl font-extrabold">
                <CountUp value={profile.bestCombo} suffix="x" />
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Khiên Streak: {profile.streakFreezes}
              </p>
            </div>

            <div className="vp-glass rounded-2xl border border-slate-200/80 p-4 transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800/80">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <Award className="h-4 w-4 text-purple-500" />
                Huy hiệu &amp; Rương
              </div>
              <p className="mt-2 text-2xl font-extrabold">
                <CountUp value={unlockedCount} />/{BADGE_CATALOG.length}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Đã mở {profile.chestsOpened} rương
              </p>
            </div>
          </div>

          {/* Mastery Level Distribution Lv 1 -> Lv 5 (Fixed compact layout) */}
          <div className="animate-fade-up stagger-4 vp-glass rounded-3xl border border-slate-200/80 p-5 md:p-6 dark:border-slate-800/80">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Phân bổ 5 cấp độ ghi nhớ &amp; chế độ luyện tập
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Từ vựng tự động nâng cấp bài tập theo mốc thành thạo SRS
                </p>
              </div>
              <button
                onClick={() => setActiveTab('practice')}
                className="text-xs font-bold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Chọn game theo cấp →
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {levelCounts.map(({ level, meta, count }) => {
                const pct = cards.length > 0 ? Math.round((count / cards.length) * 100) : 0;
                return (
                  <div
                    key={level}
                    className="flex flex-col justify-between rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5">
                        <LevelBadge level={level} compact />
                        <span className="truncate text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {meta.title}
                        </span>
                      </div>
                      <p className="mt-2.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                        {meta.gameName}
                      </p>
                    </div>
                    <div className="mt-3">
                      <div className="flex items-baseline justify-between">
                        <span className="text-xl font-extrabold">{count}</span>
                        <span className="text-[11px] font-medium text-slate-400">{pct}%</span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-indigo-500 transition-all"
                          style={{ width: `${Math.max(count > 0 ? 8 : 0, pct)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Decks Overview */}
          {decks.length > 0 && (
            <div className="animate-fade-up stagger-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Các bộ từ (Decks) của bạn
                </h3>
                <button
                  onClick={() => setActiveTab('library')}
                  className="text-xs font-bold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  Quản lý kho từ →
                </button>
              </div>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {decks.map((deck) => {
                  const deckCards = cards.filter((c) => c.deckId === deck.id);
                  const deckDue = dueCards.filter((c) => c.deckId === deck.id).length;
                  const deckCritical = criticalCards.filter((c) => c.deckId === deck.id).length;
                  return (
                    <div
                      key={deck.id}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-indigo-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span
                            className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase text-white"
                            style={{ backgroundColor: deck.color || '#4f46e5' }}
                          >
                            {deck.context}
                          </span>
                          <span className="text-xs font-semibold text-slate-500">
                            {deckCards.length} từ
                          </span>
                        </div>
                        <h4 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                          {deck.name}
                        </h4>
                        <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                          {deck.description || 'Bộ từ vựng tùy chỉnh.'}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                        <div className="flex gap-2">
                          <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                            {deckDue} đến hạn
                          </span>
                          {deckCritical > 0 && (
                            <span className="font-semibold text-rose-600 dark:text-rose-400">
                              · {deckCritical} nguy cấp
                            </span>
                          )}
                        </div>
                        <button
                          disabled={deckCards.length === 0}
                          onClick={() => {
                            const target =
                              deckDue > 0 ? dueCards.filter((c) => c.deckId === deck.id) : deckCards;
                            startSession({
                              title: `Ôn tập: ${deck.name}`,
                              items: buildSmartMixedSession(target, cards),
                            });
                          }}
                          className="font-bold text-indigo-600 hover:underline disabled:opacity-40 dark:text-indigo-400"
                        >
                          Ôn ngay →
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Quick-Preview Modal for Critical (<30%) Words */}
      {previewCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setPreviewCard(null)}
        >
          <div
            className="animate-card-in w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <LevelBadge level={previewCard.masteryLevel} compact />
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {previewCard.pos}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewCard(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                aria-label="Đóng xem nhanh"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="mt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                    {previewCard.word}
                  </h3>
                  <p className="mt-0.5 font-mono text-xs text-slate-500">
                    {previewCard.ipaUS}
                    {previewCard.ipaUK && previewCard.ipaUK !== previewCard.ipaUS
                      ? ` · ${previewCard.ipaUK}`
                      : ''}
                  </p>
                </div>
                <AudioButton text={previewCard.word} label="Nghe" size="sm" />
              </div>

              <div className="mt-3">
                <MemoryBar health={getCardHealth(previewCard)} />
              </div>

              <div className="mt-4 rounded-2xl bg-indigo-50/70 p-3.5 dark:bg-indigo-950/40">
                <p className="text-sm font-extrabold text-indigo-800 dark:text-indigo-200">
                  {previewCard.meaningVi}
                </p>
                {previewCard.definitionEn && (
                  <p className="mt-0.5 text-xs italic text-slate-600 dark:text-slate-400">
                    {previewCard.definitionEn}
                  </p>
                )}
              </div>

              {previewCard.exampleEn && (
                <div className="mt-3 rounded-2xl bg-slate-50 p-3.5 text-xs dark:bg-slate-950">
                  <p className="font-semibold text-slate-800 dark:text-slate-100">
                    “{previewCard.exampleEn}”
                  </p>
                  {previewCard.exampleVi && (
                    <p className="mt-1 text-slate-500 dark:text-slate-400">
                      {previewCard.exampleVi}
                    </p>
                  )}
                </div>
              )}

              {(previewCard.mnemonic.roots || previewCard.mnemonic.story) && (
                <div className="mt-3 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3.5 text-xs text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                  <p className="flex items-center gap-1.5 font-bold">
                    <Lightbulb className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    Mẹo ghi nhớ nhanh
                  </p>
                  {previewCard.mnemonic.roots && (
                    <p className="mt-1 opacity-90">{previewCard.mnemonic.roots}</p>
                  )}
                  {previewCard.mnemonic.story && (
                    <p className="mt-1 leading-relaxed">{previewCard.mnemonic.story}</p>
                  )}
                </div>
              )}
            </div>

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setPreviewCard(null)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = previewCard;
                  setPreviewCard(null);
                  startSession({
                    title: `Ôn riêng: ${target.word}`,
                    items: buildSmartMixedSession([target], cards),
                    isRescue: true,
                  });
                }}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-rose-500/25 transition hover:bg-rose-700 active:scale-[0.98]"
              >
                <Play className="h-3.5 w-3.5" />
                Ôn riêng từ này ngay
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

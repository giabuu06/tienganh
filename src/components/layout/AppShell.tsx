import React from 'react';
import {
  Activity,
  BookOpen,
  Cloud,
  Download,
  Flame,
  Gamepad2,
  LayoutDashboard,
  Moon,
  PlusCircle,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useApp, type ActiveTab } from '../../context/AppContext';

const NAV_ITEMS: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'input', label: 'Nhập từ AI', icon: PlusCircle },
  { id: 'practice', label: 'Luyện tập', icon: Gamepad2 },
  { id: 'library', label: 'Kho từ', icon: BookOpen },
  { id: 'settings', label: 'Cài đặt', icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    activeTab,
    setActiveTab,
    profile,
    settings,
    updateSettings,
    criticalCards,
    dueCards,
    user,
    syncing,
    canInstallPwa,
    installPwa,
  } = useApp();

  const toggleTheme = () => {
    updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090d16] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200/80 bg-white/90 px-4 py-5 backdrop-blur md:flex dark:border-slate-800 dark:bg-slate-950/90">
        <div className="flex items-center gap-3 px-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-cyan-500 text-white shadow-md shadow-indigo-500/25">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
              VocabPulse
            </h1>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              AI + SRS Khoa Học
            </p>
          </div>
        </div>

        <nav className="mt-7 flex flex-1 flex-col gap-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badgeCount =
              item.id === 'practice' && (criticalCards.length > 0 || dueCards.length > 0)
                ? criticalCards.length || dueCards.length
                : 0;

            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/25'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4.5 w-4.5" />
                  {item.label}
                </span>
                {badgeCount > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      active
                        ? 'bg-white/20 text-white'
                        : criticalCards.length > 0
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                        : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sync & Sleep Status Card */}
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/90 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
              <Cloud className="h-3.5 w-3.5 text-indigo-500" />
              {user ? (syncing ? 'Đang đồng bộ...' : 'Cloud Sync Bật') : 'Chế độ Local'}
            </span>
            <span
              className={`h-2 w-2 rounded-full ${user ? 'bg-emerald-500' : 'bg-amber-400'}`}
            />
          </div>
          {settings.sleep.enabled && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              🌙 Sleep-aware: {settings.sleep.sleepStartHour}:00 – {settings.sleep.sleepEndHour}:00
            </p>
          )}
          {canInstallPwa && (
            <button
              onClick={installPwa}
              className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-[11px] font-bold text-white transition hover:bg-indigo-700"
            >
              <Download className="h-3.5 w-3.5" />
              Cài đặt App (PWA)
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col md:pl-64">
        {/* Top Header */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200/80 bg-white/85 px-4 py-3 backdrop-blur md:px-8 dark:border-slate-800 dark:bg-slate-950/85">
          <div className="flex items-center gap-2.5 md:hidden">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-cyan-500 text-white">
              <Activity className="h-4 w-4" />
            </div>
            <span className="font-extrabold tracking-tight">VocabPulse</span>
          </div>

          <div className="hidden text-sm font-semibold text-slate-500 md:block dark:text-slate-400">
            {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className="flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-bold text-orange-700 dark:border-orange-900/50 dark:bg-orange-950/50 dark:text-orange-300"
              title="Chuỗi ngày học liên tiếp"
            >
              <Flame className="h-3.5 w-3.5 fill-orange-500 text-orange-500" />
              <span>{profile.streakDays} ngày</span>
            </div>

            <div
              className="flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 dark:border-indigo-900/50 dark:bg-indigo-950/50 dark:text-indigo-300"
              title="Tổng điểm kinh nghiệm"
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
              <span>{profile.xp} XP</span>
            </div>

            <button
              onClick={toggleTheme}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              title="Đổi giao diện Sáng / Tối"
            >
              {settings.theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-24 md:px-8 md:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white/95 px-2 py-2 backdrop-blur md:hidden dark:border-slate-800 dark:bg-slate-950/95">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-semibold transition ${
                active
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

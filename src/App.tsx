import { lazy, Suspense } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/layout/AppShell';
import { ToastLayer } from './components/layout/ToastLayer';
import { DashboardView } from './components/dashboard/DashboardView';

const InputHubView = lazy(() =>
  import('./components/input/InputHubView').then((m) => ({ default: m.InputHubView }))
);
const PracticeHubView = lazy(() =>
  import('./components/practice/PracticeHubView').then((m) => ({ default: m.PracticeHubView }))
);
const LibraryView = lazy(() =>
  import('./components/library/LibraryView').then((m) => ({ default: m.LibraryView }))
);
const SettingsView = lazy(() =>
  import('./components/settings/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const SessionRunner = lazy(() =>
  import('./components/practice/SessionRunner').then((m) => ({ default: m.SessionRunner }))
);
const HandsFreeAudioModal = lazy(() =>
  import('./components/practice/HandsFreeAudioModal').then((m) => ({
    default: m.HandsFreeAudioModal,
  }))
);

function ViewFallback() {
  return (
    <div className="flex min-h-[260px] items-center justify-center text-sm font-semibold text-slate-400">
      Đang tải giao diện...
    </div>
  );
}

function AppContent() {
  const { ready, activeTab, activeSession, endSession, handsFreeOpen, setHandsFreeOpen } = useApp();

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-bold text-slate-500 dark:bg-[#090d16]">
        Đang khởi tạo VocabPulse...
      </div>
    );
  }

  if (activeSession) {
    return (
      <Suspense fallback={<ViewFallback />}>
        <SessionRunner session={activeSession} onClose={endSession} />
        <ToastLayer />
      </Suspense>
    );
  }

  return (
    <AppShell>
      <Suspense fallback={<ViewFallback />}>
        {activeTab === 'dashboard' && <DashboardView />}
        {activeTab === 'input' && <InputHubView />}
        {activeTab === 'practice' && <PracticeHubView />}
        {activeTab === 'library' && <LibraryView />}
        {activeTab === 'settings' && <SettingsView />}
      </Suspense>
      {handsFreeOpen && (
        <Suspense fallback={null}>
          <HandsFreeAudioModal onClose={() => setHandsFreeOpen(false)} />
        </Suspense>
      )}
      <ToastLayer />
    </AppShell>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}

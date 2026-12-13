import { X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export function ToastLayer() {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed right-4 bottom-20 z-50 flex max-w-sm flex-col gap-2 md:bottom-6">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-indigo-200 bg-white/95 p-3.5 shadow-xl backdrop-blur dark:border-indigo-800 dark:bg-slate-900/95"
        >
          <div className="text-2xl leading-none">{t.icon || '✨'}</div>
          <div className="flex-1 text-sm">
            <p className="font-bold text-slate-900 dark:text-white">{t.title}</p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{t.message}</p>
          </div>
          <button
            onClick={() => dismissToast(t.id)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

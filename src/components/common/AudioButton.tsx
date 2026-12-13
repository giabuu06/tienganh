import { Volume2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface AudioButtonProps {
  text: string;
  accent?: 'en-US' | 'en-GB';
  label?: string;
  size?: 'sm' | 'md';
}

export function AudioButton({ text, accent, label, size = 'md' }: AudioButtonProps) {
  const { speak } = useApp();

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        speak(text, accent);
      }}
      className={`inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white font-medium text-slate-700 shadow-xs transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/60 ${
        size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm'
      }`}
      title={`Nghe phát âm ${accent ?? ''}`}
    >
      <Volume2 className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
      {label && <span>{label}</span>}
    </button>
  );
}

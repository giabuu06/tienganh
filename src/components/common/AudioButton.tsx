import { Volume2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface AudioButtonProps {
  text: string;
  accent?: 'en-US' | 'en-GB';
  label?: string;
  size?: 'sm' | 'md';
}

export function AudioButton({ text, accent, label, size = 'md' }: AudioButtonProps) {
  const { speak, speakingText } = useApp();
  const isPlaying =
    Boolean(speakingText) && speakingText!.trim().toLowerCase() === text.trim().toLowerCase();

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        speak(text, accent);
      }}
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium shadow-xs transition active:scale-95 ${
        isPlaying
          ? 'border-indigo-400 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-500/20 dark:border-indigo-500 dark:bg-indigo-950/70 dark:text-indigo-200'
          : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/60'
      } ${size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm'}`}
      title={`Nghe phát âm ${accent ?? ''}`}
    >
      {isPlaying ? (
        <span
          className={`inline-flex items-end gap-[2px] ${size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'}`}
          aria-label="Đang phát âm"
        >
          <span className="eq-bar-1 h-full w-[2.5px] rounded-full bg-current" />
          <span className="eq-bar-2 h-full w-[2.5px] rounded-full bg-current" />
          <span className="eq-bar-3 h-full w-[2.5px] rounded-full bg-current" />
          <span className="eq-bar-4 h-full w-[2.5px] rounded-full bg-current" />
        </span>
      ) : (
        <Volume2 className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
      )}
      {label && <span>{label}</span>}
    </button>
  );
}

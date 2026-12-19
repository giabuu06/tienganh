import { HeartPulse } from 'lucide-react';

interface MemoryBarProps {
  health: number;
  isNew?: boolean;
  compact?: boolean;
}

export function MemoryBar({ health, isNew = false, compact = false }: MemoryBarProps) {
  if (isNew) {
    return (
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
          Từ mới
        </span>
      </div>
    );
  }

  const isCritical = health < 30;
  const isWarning = health >= 30 && health < 65;

  const barColor = isCritical
    ? 'bg-rose-500'
    : isWarning
    ? 'bg-amber-500'
    : 'bg-emerald-500';

  const textColor = isCritical
    ? 'text-rose-600 dark:text-rose-400'
    : isWarning
    ? 'text-amber-600 dark:text-amber-400'
    : 'text-emerald-600 dark:text-emerald-400';

  return (
    <div className={`flex items-center gap-2 ${compact ? 'w-28' : 'w-full'}`}>
      <HeartPulse
        className={`h-3.5 w-3.5 shrink-0 ${textColor} ${isCritical ? 'animate-pulse' : ''}`}
      />
      <div
        className={`h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800 ${
          isCritical ? 'animate-danger-ring' : ''
        }`}
      >
        <div
          className={`h-full rounded-full transition-all duration-500 animate-shimmer ${barColor}`}
          style={{ width: `${Math.max(4, Math.min(100, health))}%` }}
        />
      </div>
      <span className={`min-w-[34px] text-right font-mono text-xs font-semibold ${textColor}`}>
        {health}%
      </span>
    </div>
  );
}

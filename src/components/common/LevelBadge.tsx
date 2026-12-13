import type { MasteryLevel } from '../../types/vocab';
import { MASTERY_META } from '../../engine/mastery';

export function LevelBadge({
  level,
  compact = false,
}: {
  level: MasteryLevel;
  compact?: boolean;
}) {
  const meta = MASTERY_META[level];
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.badgeColor}`}
    >
      <span>Lv {meta.level}</span>
      {!compact && <span className="opacity-75">· {meta.title}</span>}
    </span>
  );
}

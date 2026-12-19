export type MascotMood = 'happy' | 'excited' | 'urgent' | 'sleepy' | 'celebrate';

interface StudyMascotProps {
  mood?: MascotMood;
  size?: number;
  className?: string;
}

export function StudyMascot({ mood = 'happy', size = 64, className = '' }: StudyMascotProps) {
  const gradId = `sp-mascot-grad-${mood}`;

  const palette =
    mood === 'urgent'
      ? { a: '#f43f5e', b: '#fb923c', cheek: '#fecdd3', glow: 'rgba(244,63,94,0.35)' }
      : mood === 'sleepy'
      ? { a: '#6366f1', b: '#8b5cf6', cheek: '#ddd6fe', glow: 'rgba(139,92,246,0.3)' }
      : mood === 'celebrate' || mood === 'excited'
      ? { a: '#10b981', b: '#06b6d4', cheek: '#fef08a', glow: 'rgba(16,185,129,0.35)' }
      : { a: '#4f46e5', b: '#06b6d4', cheek: '#a5f3fc', glow: 'rgba(79,70,229,0.32)' };

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      aria-label="StudyPlus Pulse Buddy"
    >
      {/* Subtle aura */}
      <div
        className="absolute inset-1 rounded-full blur-md"
        style={{ background: palette.glow }}
      />

      <svg
        width={size}
        height={size}
        viewBox="0 0 80 80"
        fill="none"
        className={`relative z-10 ${mood === 'celebrate' ? 'animate-float' : 'animate-mascot-bob'}`}
      >
        <defs>
          <linearGradient id={gradId} x1="12" y1="10" x2="68" y2="70" gradientUnits="userSpaceOnUse">
            <stop stopColor={palette.a} />
            <stop offset="1" stopColor={palette.b} />
          </linearGradient>
        </defs>

        {/* Top spark antenna */}
        <path
          d="M40 10 L40 19"
          stroke={palette.b}
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <circle cx="40" cy="9" r="4" fill={mood === 'celebrate' ? '#f59e0b' : palette.b} />

        {/* Rounded crystal/droplet body */}
        <path
          d="M40 18 C59 18 68 29 68 45 C68 61 56 69 40 69 C24 69 12 61 12 45 C12 29 21 18 40 18 Z"
          fill={`url(#${gradId})`}
        />

        {/* Soft specular highlight */}
        <path
          d="M25 28 C30 23 41 22 49 25"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="3.2"
          strokeLinecap="round"
        />

        {/* Face visor */}
        <rect x="20" y="33" width="40" height="23" rx="11.5" fill="rgba(255,255,255,0.92)" />

        {/* Cheeks */}
        <ellipse cx="26.5" cy="48.5" rx="3" ry="1.8" fill={palette.cheek} opacity="0.9" />
        <ellipse cx="53.5" cy="48.5" rx="3" ry="1.8" fill={palette.cheek} opacity="0.9" />

        {/* Eyes */}
        {mood === 'sleepy' ? (
          <>
            <path d="M27.5 43.5 Q31 46 34.5 43.5" stroke="#1e293b" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M45.5 43.5 Q49 46 52.5 43.5" stroke="#1e293b" strokeWidth="2.4" strokeLinecap="round" />
          </>
        ) : mood === 'celebrate' || mood === 'excited' ? (
          <>
            <path d="M27.5 44 Q31 39.5 34.5 44" stroke="#0f172a" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M45.5 44 Q49 39.5 52.5 44" stroke="#0f172a" strokeWidth="2.6" strokeLinecap="round" />
          </>
        ) : mood === 'urgent' ? (
          <>
            <circle cx="31" cy="43.5" r="3" fill="#0f172a" />
            <circle cx="49" cy="43.5" r="3" fill="#0f172a" />
            <path d="M27 38.5 L34 40.5" stroke="#e11d48" strokeWidth="2" strokeLinecap="round" />
            <path d="M53 38.5 L46 40.5" stroke="#e11d48" strokeWidth="2" strokeLinecap="round" />
          </>
        ) : (
          <g className="animate-mascot-blink">
            <circle cx="31" cy="43" r="3.1" fill="#0f172a" />
            <circle cx="49" cy="43" r="3.1" fill="#0f172a" />
            <circle cx="32" cy="41.8" r="1.1" fill="#ffffff" />
            <circle cx="50" cy="41.8" r="1.1" fill="#ffffff" />
          </g>
        )}

        {/* Mouth */}
        {mood === 'sleepy' ? (
          <circle cx="40" cy="49.5" r="2" fill="#475569" />
        ) : mood === 'urgent' ? (
          <path d="M36 50.5 Q40 48.2 44 50.5" stroke="#0f172a" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        ) : mood === 'celebrate' ? (
          <path d="M34.5 47.5 Q40 54.5 45.5 47.5 Z" fill="#0f172a" />
        ) : (
          <path d="M36 48 Q40 52 44 48" stroke="#0f172a" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        )}

        {/* Sleepy floating Zzz */}
        {mood === 'sleepy' && (
          <g className="animate-zzz" fill="#6366f1" fontWeight="800" fontFamily="sans-serif">
            <text x="57" y="25" fontSize="11">z</text>
            <text x="64" y="17" fontSize="13">Z</text>
          </g>
        )}

        {/* Celebrate mini sparkles */}
        {mood === 'celebrate' && (
          <>
            <path d="M13 24 L15 20 L17 24 L21 26 L17 28 L15 32 L13 28 L9 26 Z" fill="#f59e0b" />
            <path d="M66 20 L67.5 17 L69 20 L72 21.5 L69 23 L67.5 26 L66 23 L63 21.5 Z" fill="#06b6d4" />
          </>
        )}
      </svg>
    </div>
  );
}

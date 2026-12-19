import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';

interface CountUpProps {
  value: number;
  suffix?: string;
  durationMs?: number;
}

export function CountUp({ value, suffix = '', durationMs = 550 }: CountUpProps) {
  const { settings } = useApp();
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(0);

  useEffect(() => {
    if (settings.reducedMotion) {
      setDisplay(value);
      fromRef.current = value;
      return;
    }

    const startVal = fromRef.current;
    const diff = value - startVal;
    if (diff === 0) {
      setDisplay(value);
      return;
    }

    let rafId = 0;
    const startTs = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTs;
      const t = Math.min(1, elapsed / durationMs);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(startVal + diff * eased));

      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        fromRef.current = value;
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs, settings.reducedMotion]);

  return (
    <span>
      {display}
      {suffix}
    </span>
  );
}

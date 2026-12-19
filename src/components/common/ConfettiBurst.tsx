import { useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';

interface ConfettiBurstProps {
  triggerKey: number;
  intensity?: 'normal' | 'celebration';
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vr: number;
  alpha: number;
  shape: 'rect' | 'circle';
  gravity: number;
}

const COLORS = ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#f43f5e', '#a855f7'];

export function ConfettiBurst({ triggerKey, intensity = 'normal' }: ConfettiBurstProps) {
  const { settings } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastTriggerRef = useRef<number>(0);

  useEffect(() => {
    if (!triggerKey || triggerKey === lastTriggerRef.current) return;
    lastTriggerRef.current = triggerKey;
    if (settings.reducedMotion) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const count = intensity === 'celebration' ? 110 : 48;
    const originX = width / 2;
    const originY = intensity === 'celebration' ? height * 0.36 : height * 0.22;

    const particles: Particle[] = Array.from({ length: count }, (_, i) => {
      const spread = intensity === 'celebration' ? Math.PI * 1.15 : Math.PI * 0.85;
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * spread;
      const speed =
        (intensity === 'celebration' ? 6.5 : 4.5) + Math.random() * (intensity === 'celebration' ? 8.5 : 6);
      return {
        x: originX + (Math.random() - 0.5) * 40,
        y: originY + (Math.random() - 0.5) * 20,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - Math.random() * 2,
        size: 5 + Math.random() * 6,
        color: COLORS[i % COLORS.length],
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.24,
        alpha: 1,
        shape: i % 3 === 0 ? 'circle' : 'rect',
        gravity: 0.22 + Math.random() * 0.12,
      };
    });

    let rafId = 0;
    let frame = 0;
    const maxFrames = intensity === 'celebration' ? 120 : 80;

    const tick = () => {
      frame += 1;
      ctx.clearRect(0, 0, width, height);

      let alive = 0;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.vx *= 0.99;
        p.rotation += p.vr;
        if (frame > maxFrames * 0.55) {
          p.alpha = Math.max(0, 1 - (frame - maxFrames * 0.55) / (maxFrames * 0.45));
        }

        if (p.alpha > 0.01 && p.y < height + 30) {
          alive += 1;
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          if (p.shape === 'circle') {
            ctx.beginPath();
            ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
          }
          ctx.restore();
        }
      }

      if (alive > 0 && frame < maxFrames) {
        rafId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [triggerKey, intensity, settings.reducedMotion]);

  if (settings.reducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[70]"
    />
  );
}

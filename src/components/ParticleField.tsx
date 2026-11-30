import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import { useReducedMotion } from 'motion/react';

export interface SparkleEmitOptions {
  count?: number;
  spread?: number;
  tone?: 'cyan' | 'cobalt' | 'ice';
}

export interface ParticleFieldHandle {
  emitSparkles: (x: number, y: number, options?: SparkleEmitOptions) => void;
}

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  baseAlpha: number;
  phase: number;
  phaseSpeed: number;
  hue: 'cyan' | 'blue' | 'sky';
  isStar: boolean;
}

interface BurstSparkle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  rotation: number;
  vRot: number;
  color: string;
}

const COLOR_MAP: Record<AmbientParticle['hue'], string> = {
  cyan: '56, 189, 248',
  blue: '59, 130, 246',
  sky: '125, 211, 252',
};

const BURST_PALETTES: Record<NonNullable<SparkleEmitOptions['tone']>, string[]> = {
  cyan: ['34, 211, 238', '56, 189, 248', '186, 230, 253'],
  cobalt: ['59, 130, 246', '96, 165, 250', '56, 189, 248'],
  ice: ['147, 197, 253', '186, 230, 253', '56, 189, 248'],
};

export const ParticleField = forwardRef<ParticleFieldHandle>(function ParticleField(_props, ref) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const burstsRef = useRef<BurstSparkle[]>([]);
  const prefersReducedMotion = useReducedMotion();

  useImperativeHandle(
    ref,
    () => ({
      emitSparkles(x: number, y: number, options?: SparkleEmitOptions) {
        if (prefersReducedMotion) return;
        const count = options?.count ?? 6;
        const spread = options?.spread ?? 26;
        const palette = BURST_PALETTES[options?.tone ?? 'cyan'];

        // Cap active burst particles so rapid clicking stays effortless at 60fps
        if (burstsRef.current.length > 48) {
          burstsRef.current.splice(0, burstsRef.current.length - 40);
        }

        for (let i = 0; i < count; i++) {
          const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.65;
          const speed = 0.55 + Math.random() * 1.15;
          const offset = Math.random() * spread * 0.45;
          burstsRef.current.push({
            x: x + Math.cos(angle) * offset,
            y: y + Math.sin(angle) * offset,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 0.25,
            size: 1.8 + Math.random() * 2.2,
            life: 0,
            maxLife: 24 + Math.random() * 18,
            rotation: Math.random() * Math.PI,
            vRot: (Math.random() - 0.5) * 0.12,
            color: palette[i % palette.length],
          });
        }
      },
    }),
    [prefersReducedMotion],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const isCompact = width < 768;
    const count = isCompact ? 18 : 34;
    const hues: AmbientParticle['hue'][] = ['cyan', 'blue', 'sky'];

    const particles: AmbientParticle[] = Array.from({ length: count }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.18,
      vy: -0.08 - Math.random() * 0.16,
      radius: 0.9 + Math.random() * 1.6,
      baseAlpha: 0.14 + Math.random() * 0.34,
      phase: Math.random() * Math.PI * 2,
      phaseSpeed: 0.012 + Math.random() * 0.02,
      hue: hues[idx % hues.length],
      isStar: idx % 6 === 0,
    }));

    const drawSparkleStar = (
      cx: number,
      cy: number,
      size: number,
      alpha: number,
      rgb: string,
      rotation = 0,
    ) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rotation);
      ctx.fillStyle = `rgba(${rgb}, ${alpha})`;
      ctx.beginPath();
      const inner = size * 0.24;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const b = a + Math.PI / 4;
        if (i === 0) ctx.moveTo(Math.cos(a) * size, Math.sin(a) * size);
        else ctx.lineTo(Math.cos(a) * size, Math.sin(a) * size);
        ctx.lineTo(Math.cos(b) * inner, Math.sin(b) * inner);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    if (prefersReducedMotion) {
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        const rgb = COLOR_MAP[p.hue];
        ctx.fillStyle = `rgba(${rgb}, ${p.baseAlpha * 0.65})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      window.addEventListener('resize', resize);
      return () => window.removeEventListener('resize', resize);
    }

    let rafId = 0;
    let running = true;

    const frame = () => {
      if (!running) return;
      if (document.visibilityState === 'hidden') {
        rafId = window.requestAnimationFrame(frame);
        return;
      }

      ctx.clearRect(0, 0, width, height);

      // Draw gentle drifting ambient particles & occasional tiny sparkles
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.phase += p.phaseSpeed;

        if (p.y < -12) {
          p.y = height + 12;
          p.x = Math.random() * width;
        }
        if (p.x < -12) p.x = width + 12;
        if (p.x > width + 12) p.x = -12;

        const twinkle = 0.5 + 0.5 * Math.sin(p.phase);
        const alpha = p.baseAlpha * (0.45 + 0.55 * twinkle);
        const rgb = COLOR_MAP[p.hue];

        if (p.isStar && twinkle > 0.62) {
          drawSparkleStar(p.x, p.y, p.radius * 2.5, alpha * 1.1, rgb, p.phase * 0.3);
        } else {
          ctx.fillStyle = `rgba(${rgb}, ${alpha})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw short-lived localized button-interaction sparkles
      const bursts = burstsRef.current;
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.life += 1;
        if (b.life >= b.maxLife) {
          bursts.splice(i, 1);
          continue;
        }
        b.x += b.vx;
        b.y += b.vy;
        b.vx *= 0.96;
        b.vy *= 0.96;
        b.rotation += b.vRot;

        const progress = b.life / b.maxLife;
        const alpha = progress < 0.2 ? progress / 0.2 : 1 - (progress - 0.2) / 0.8;
        drawSparkleStar(
          b.x,
          b.y,
          b.size * (1 - progress * 0.35),
          Math.max(0, alpha * 0.88),
          b.color,
          b.rotation,
        );
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    window.addEventListener('resize', resize);

    return () => {
      running = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [prefersReducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-20"
    />
  );
});

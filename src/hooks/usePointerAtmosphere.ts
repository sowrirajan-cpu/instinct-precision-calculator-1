import { useEffect, useState, type RefObject } from 'react';

interface PointerAtmosphereOptions {
  containerRef: RefObject<HTMLElement | null>;
}

/**
 * Smoothly interpolates cursor coordinates via requestAnimationFrame and updates
 * CSS custom properties (--cursor-x, --cursor-y, --cursor-active) directly on the
 * container DOM node — causing zero React re-renders during mouse movement.
 * Automatically disables on coarse/touch pointers or prefers-reduced-motion.
 */
export function usePointerAtmosphere({ containerRef }: PointerAtmosphereOptions) {
  const [isFinePointer, setIsFinePointer] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const pointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const syncCapabilities = () => {
      setIsFinePointer(pointerQuery.matches && !motionQuery.matches);
    };

    syncCapabilities();
    pointerQuery.addEventListener('change', syncCapabilities);
    motionQuery.addEventListener('change', syncCapabilities);

    return () => {
      pointerQuery.removeEventListener('change', syncCapabilities);
      motionQuery.removeEventListener('change', syncCapabilities);
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !isFinePointer) {
      if (el) {
        el.style.setProperty('--cursor-active', '0');
      }
      return;
    }

    let targetX = window.innerWidth * 0.5;
    let targetY = window.innerHeight * 0.45;
    let currentX = targetX;
    let currentY = targetY;
    let targetActive = 0;
    let currentActive = 0;
    let rafId = 0;
    let running = true;

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      targetX = e.clientX;
      targetY = e.clientY;
      targetActive = 1;
    };

    const handlePointerLeave = () => {
      targetActive = 0;
    };

    const tick = () => {
      if (!running) return;
      // Smooth exponential smoothing (~60fps)
      currentX += (targetX - currentX) * 0.11;
      currentY += (targetY - currentY) * 0.11;
      currentActive += (targetActive - currentActive) * 0.08;

      el.style.setProperty('--cursor-x', `${currentX.toFixed(1)}px`);
      el.style.setProperty('--cursor-y', `${currentY.toFixed(1)}px`);
      el.style.setProperty('--cursor-active', currentActive.toFixed(3));

      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      running = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', handlePointerLeave);
    };
  }, [containerRef, isFinePointer]);

  return { isFinePointer };
}

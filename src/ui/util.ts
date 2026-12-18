import { useEffect, useState, type RefObject } from 'react';
import { msUntilNextDay } from '../game/daily';

/** Keep the app sized to the visual viewport so mobile keyboards never hide the input. */
export function useVisualViewport(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const vv = window.visualViewport;
    const apply = () => {
      const el = ref.current;
      if (!el) return;
      if (vv) {
        el.style.height = `${vv.height}px`;
        el.style.transform = `translateY(${vv.offsetTop}px)`;
      } else {
        el.style.height = `${window.innerHeight}px`;
      }
    };
    apply();
    vv?.addEventListener('resize', apply);
    vv?.addEventListener('scroll', apply);
    window.addEventListener('resize', apply);
    return () => {
      vv?.removeEventListener('resize', apply);
      vv?.removeEventListener('scroll', apply);
      window.removeEventListener('resize', apply);
    };
  }, [ref]);
}

export function useCountdown() {
  const [ms, setMs] = useState(msUntilNextDay());
  useEffect(() => {
    const id = setInterval(() => setMs(msUntilNextDay()), 1000);
    return () => clearInterval(id);
  }, []);
  return ms;
}

export function hms(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function useSystemReducedMotion() {
  const q = '(prefers-reduced-motion: reduce)';
  const [r, setR] = useState(() => window.matchMedia?.(q).matches ?? false);
  useEffect(() => {
    const m = window.matchMedia?.(q);
    if (!m) return;
    const on = () => setR(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return r;
}

export const RANK_QUIPS: Record<number, string> = {
  0: 'The dirt remains undefeated.',
  1: 'A faint shimmer and big dreams.',
  2: 'An honest glow. Mom would be proud.',
  3: 'The crops respect you now.',
  4: 'A warm golden aura settles over the farm.',
  5: 'Peasants speak your name in whispers.',
  6: 'Your farm rises on the clouds. Taxes are paid in aura.',
  7: 'The harvest has become scripture.',
  8: 'Farmed so hard the cosmos noticed.',
};

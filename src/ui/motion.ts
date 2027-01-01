import { useEffect, useRef, type RefObject } from 'react';
import { gsap } from 'gsap';
import { still } from './Mark.tsx';

/** How a page moves as it is read. Each module has its own, so turning a page feels like going somewhere. */
export type Move = 'rise' | 'left' | 'right' | 'zoom' | 'tilt' | 'wipe' | 'drop';
const FROM: Readonly<Record<Move, gsap.TweenVars>> = {
  rise: { y: 30, opacity: 0 }, left: { x: -34, opacity: 0 }, right: { x: 34, opacity: 0 }, zoom: { scale: 0.94, opacity: 0 }, drop: { y: -22, opacity: 0 },
  tilt: { y: 34, rotationX: -14, transformPerspective: 900, transformOrigin: '50% 100%', opacity: 0 }, wipe: { clipPath: 'inset(0 100% 0 0)', opacity: 0.2 },
};
const TO: gsap.TweenVars = { x: 0, y: 0, scale: 1, rotationX: 0, opacity: 1, duration: 0.62, ease: 'power3.out', clearProps: 'transform,opacity,clipPath,transformOrigin' };

/**
 * Items settle into place the first time they are seen: at once for what is on the screen, and on the way
 * down for the rest. Nothing is hidden by the stylesheet, so a page is whole even if this never runs.
 */
function reveal(el: HTMLElement, pick: string, move: Move, root: Element | null) {
  const waiting = new Set<Element>();
  let batch = 0;
  const view = new IntersectionObserver((entries) => {
    const shown = entries.filter((e) => e.isIntersecting).map((e) => e.target);
    shown.forEach((t, i) => {
      view.unobserve(t);
      waiting.delete(t);
      const own = (t as HTMLElement).dataset.move as Move | undefined;
      gsap.fromTo(t, FROM[own && own in FROM ? own : move], { ...TO, ...(own === 'wipe' || (!own && move === 'wipe') ? { clipPath: 'inset(0 0% 0 0)' } : {}), delay: Math.min(0.32, i * 0.045), overwrite: 'auto' });
    });
    batch++;
  }, { root, rootMargin: batch ? '0px 0px -7% 0px' : '0px' });
  el.querySelectorAll(pick).forEach((x) => { waiting.add(x); view.observe(x); });
  return () => { view.disconnect(); gsap.killTweensOf([...el.querySelectorAll(pick)]); };
}
export function useEnter<T extends HTMLElement>(key: unknown = 0, move: Move = 'rise'): RefObject<T | null> {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    return !el || still() ? undefined : reveal(el, '[data-in]', move, el.closest('.stage'));
  }, [key, move]);
  return ref;
}
/** The same for a page that scrolls with the window. */
export function useReveal<T extends HTMLElement>(): RefObject<T | null> {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    return !el || still() ? undefined : reveal(el, '[data-reveal]', 'rise', null);
  }, []);
  return ref;
}
/** Counts up to a number when it comes into view. The real value is in the page from the start. */
export function useCount(value: number, digits = 0): RefObject<HTMLElement | null> {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || still() || !value) return;
    const at = { n: 0 };
    const view = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      view.disconnect();
      gsap.to(at, { n: value, duration: 1.1, ease: 'power3.out', onUpdate: () => { el.textContent = at.n.toFixed(digits); }, onComplete: () => { el.textContent = value.toFixed(digits); } });
    });
    view.observe(el);
    return () => { view.disconnect(); gsap.killTweensOf(at); el.textContent = value.toFixed(digits); };
  }, [value, digits]);
  return ref;
}

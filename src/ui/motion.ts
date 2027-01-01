import { useEffect, useRef, type RefObject } from 'react';
import { gsap } from 'gsap';
import { still } from './Mark.tsx';

/** Children marked `data-in` settle into place once. Nothing is hidden if the script never runs. */
export function useEnter<T extends HTMLElement>(key: unknown = 0): RefObject<T | null> {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || still()) return;
    const ctx = gsap.context(() => {
      const items = el.querySelectorAll('[data-in]');
      if (items.length) gsap.from(items, { y: 18, opacity: 0, duration: 0.55, ease: 'power3.out', stagger: 0.045, clearProps: 'transform,opacity' });
    }, el);
    return () => ctx.revert();
  }, [key]);
  return ref;
}
/** The same, but each item waits until it is scrolled into view. */
export function useReveal<T extends HTMLElement>(): RefObject<T | null> {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || still()) return;
    const view = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      view.unobserve(e.target);
      gsap.fromTo(e.target, { y: 34, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, ease: 'power3.out', clearProps: 'transform,opacity' });
    }), { rootMargin: '0px 0px -8% 0px' });
    el.querySelectorAll('[data-reveal]').forEach((x) => view.observe(x));
    return () => view.disconnect();
  }, []);
  return ref;
}

import { useEffect, useId, useRef } from 'react';
import { gsap } from 'gsap';

/**
 * Two hooks that only close around each other in the right order: the order and the change. At rest
 * they are latched. While Klərvoians is waiting they ease apart, and they shut when it is sure.
 */
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.calm !== undefined;

export function Mark({ size = 28, state = 'rest', flat = false }: { readonly size?: number; readonly state?: 'rest' | 'wait' | 'intro'; readonly flat?: boolean }) {
  const id = useId();
  const box = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || state === 'rest' || still()) return;
    const ctx = gsap.context(() => {
      const open = { a: { x: -5, y: -5 }, b: { x: 5, y: 5 } };
      if (state === 'intro') {
        gsap.timeline()
          .from('.hook-a', { ...open.a, x: -26, opacity: 0, duration: 0.7, ease: 'power4.out' })
          .from('.hook-b', { ...open.b, x: 26, opacity: 0, duration: 0.7, ease: 'power4.out' }, '<0.08')
          .fromTo(el, { scale: 0.94, transformOrigin: '50% 50%' }, { scale: 1, duration: 0.5, ease: 'back.out(3)' }, '-=0.25');
      } else {
        gsap.timeline({ repeat: -1, repeatDelay: 0.35 })
          .to('.hook-a', { ...open.a, duration: 0.55, ease: 'power2.inOut' }).to('.hook-b', { ...open.b, duration: 0.55, ease: 'power2.inOut' }, '<')
          .to(el, { rotation: '+=90', transformOrigin: '50% 50%', duration: 0.7, ease: 'power3.inOut' })
          .to('.hook-a,.hook-b', { x: 0, y: 0, duration: 0.35, ease: 'power4.in' });
      }
    }, el);
    return () => ctx.revert();
  }, [state]);
  return (
    <svg ref={box} className="mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      {!flat && <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#8bd450" /><stop offset=".58" stopColor="#20b99a" /><stop offset="1" stopColor="#5b9cff" /></linearGradient></defs>}
      <g fill={flat ? 'currentColor' : `url(#${id})`}>
        <path className="hook-a" d="M8 8H38V26H26V38H8Z" />
        <path className="hook-b" d="M56 56H26V44H38L44 38V26H56Z" />
      </g>
    </svg>
  );
}
export const Brand = ({ href = '#', size = 26 }: { readonly href?: string; readonly size?: number }) => (
  <a className="brand" href={href} aria-label="Klərvoians home"><Mark size={size} /><span>Klərvoians</span></a>
);

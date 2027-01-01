import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { productOf } from '../shop/catalog.ts';
import type { Shape } from '../shop/types.ts';
import { Icon } from './Icon.tsx';
import { still } from './Mark.tsx';
import type { Look } from './stage3d.ts';

// Three.js is the heaviest thing here, so it loads only when something is about to be shown.
const load = () => import('./stage3d.ts');

export function Photo({ shape, ink, label, image }: Look) {
  const [src, set] = useState('');
  useEffect(() => {
    let live = true;
    load().then((m) => m.shoot({ shape, ink, label, image })).then((url) => { if (live) set(url); }).catch(() => undefined);
    return () => { live = false; };
  }, [shape, ink, label, image]);
  return <span className="photo">{src ? <img src={src} alt="" /> : <Icon name={shape as Shape} size={26} />}</span>;
}

/** The printed piece in 3D. Drag or use the arrow keys to turn it. */
export function Viewer({ shape, ink, label, image }: Look) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<{ show: (l: Look) => void } | null>(null);
  const look = useRef<Look>({ shape, ink, label, image });
  const [failed, fail] = useState(false);
  useEffect(() => {
    look.current = { shape, ink, label, image };
    stage.current?.show(look.current);
  }, [shape, ink, label, image]);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let closed = false;
    let clean = () => {};
    load().then((m) => {
      if (closed) return;
      const s = m.makeStage(el);
      const quiet = still();
      let held = '';
      let seen = false;
      let dragging = false;
      let velocity = 0;
      const turn = s.pivot.rotation;
      const tick = () => {
        if (!seen) return;
        if (!dragging && !quiet) {
          turn.y += velocity + 0.0032;
          velocity *= 0.94;
        }
        s.draw();
      };
      const size = new ResizeObserver(() => { if (el.clientWidth) { s.size(el.clientWidth, el.clientHeight, Math.min(devicePixelRatio, 2)); s.draw(); } });
      const view = new IntersectionObserver(([e]) => { seen = !!e?.isIntersecting; });
      const show = (next: Look) => void s.show(next).then((ready) => {
        if (!ready || closed) return;
        const [x, y] = s.rest(next.shape);
        if (held !== next.shape) {
          held = next.shape;
          velocity = 0;
          turn.set(x, y, 0);
          if (!quiet) { gsap.from(turn, { y: y - 1.5, duration: 1.1, ease: 'power3.out' }); gsap.fromTo(s.pivot.scale, { x: 0.86, y: 0.86, z: 0.86 }, { x: 1, y: 1, z: 1, duration: 0.7, ease: 'power3.out' }); }
        } else if (!quiet) gsap.fromTo(s.pivot.scale, { x: 0.96, y: 0.96, z: 0.96 }, { x: 1, y: 1, z: 1, duration: 0.45, ease: 'power3.out' });
        s.draw();
      });
      const down = (e: PointerEvent) => { dragging = true; el.setPointerCapture(e.pointerId); };
      const move = (e: PointerEvent) => {
        if (!dragging) return;
        velocity = e.movementX * 0.006;
        turn.y += e.movementX * 0.009;
        turn.x = Math.max(-0.7, Math.min(0.9, turn.x + e.movementY * 0.006));
      };
      const up = () => { dragging = false; };
      const key = (e: KeyboardEvent) => {
        const by = { ArrowLeft: -0.3, ArrowRight: 0.3 }[e.key];
        if (by === undefined) return;
        e.preventDefault();
        if (quiet) { turn.y += by; s.draw(); } else gsap.to(turn, { y: turn.y + by, duration: 0.35, ease: 'power2.out' });
      };
      size.observe(el); view.observe(el);
      el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('keydown', key);
      gsap.ticker.add(tick);
      stage.current = { show };
      show(look.current);
      clean = () => {
        gsap.ticker.remove(tick); gsap.killTweensOf(turn); gsap.killTweensOf(s.pivot.scale);
        size.disconnect(); view.disconnect();
        el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('keydown', key);
        stage.current = null;
        s.close();
      };
    }).catch(() => { if (!closed) fail(true); });
    return () => { closed = true; clean(); };
  }, []);
  if (failed) return <div className="viewer"><Icon name={shape} size={90} /><p className="muted small">3D preview needs WebGL, which is off in this browser.</p></div>;
  return <div className="viewer"><canvas ref={canvas} tabIndex={0} role="img" aria-label={`${productOf(shape).name} in ${ink}. Use the left and right arrow keys to turn it.`} /></div>;
}

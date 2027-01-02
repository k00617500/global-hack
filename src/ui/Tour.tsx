import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Stop } from '../data/tour.ts';
import type { View } from '../shop/assist.ts';
import { Banner } from './Banner.tsx';
import { Icon } from './Icon.tsx';

interface Box { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
let asked = false;
/** Opens the tour as soon as the next screen is there, for someone who just finished setup. */
export const askForTour = () => { asked = true; };
const GAP = 14;

/** Where the card goes: below, above, beside, or over the bottom of something that fills the screen. */
function place(box: Box | null, w: number, h: number, W: number, H: number): { left: number; top: number } {
  const clampX = (x: number) => Math.min(W - w - 12, Math.max(12, x));
  const clampY = (y: number) => Math.min(H - h - 12, Math.max(12, y));
  if (!box) return { left: (W - w) / 2, top: (H - h) / 2 };
  const middle = clampX(box.x + box.w / 2 - w / 2);
  if (box.y + box.h + GAP + h < H) return { left: middle, top: box.y + box.h + GAP };
  if (box.y - GAP - h > 0) return { left: middle, top: box.y - GAP - h };
  if (box.x + box.w + GAP + w < W) return { left: box.x + box.w + GAP, top: clampY(box.y + box.h / 2 - h / 2) };
  if (box.x - GAP - w > 0) return { left: box.x - GAP - w, top: clampY(box.y + box.h / 2 - h / 2) };
  return { left: middle, top: H - h - 16 };
}

function Guide({ stops, scope, onView, onClose }: { readonly stops: readonly Stop[]; readonly scope: () => HTMLElement | null; readonly onView?: ((v: View) => void) | undefined; readonly onClose: () => void }) {
  const [at, setAt] = useState(-1);
  const [box, setBox] = useState<Box | null>(null);
  const [spot, setSpot] = useState({ left: 0, top: 0 });
  const card = useRef<HTMLDivElement>(null);
  const stop = stops[at];
  const latest = useRef({ onView, onClose });
  latest.current = { onView, onClose };
  useEffect(() => {
    const root = document.getElementById('root');
    const before = document.activeElement as HTMLElement | null;
    // The page behind stays in view but cannot be clicked or reached with the keyboard.
    if (root) root.inert = true;
    return () => { if (root) root.inert = false; before?.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => { card.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true }); }, [at]);
  useEffect(() => { if (stop?.view) latest.current.onView?.(stop.view); }, [stop]);
  useEffect(() => {
    let frame = 0;
    let shown: Element | null = null;
    let last = '';
    // The target can move: pages load, lists grow and the window is resized.
    const follow = () => {
      frame = requestAnimationFrame(follow);
      const el = stop?.target ? (stop.target.startsWith('#') ? document : scope() ?? document).querySelector(stop.target) : null;
      if (el && el !== shown) { shown = el; el.scrollIntoView({ block: el.clientHeight > innerHeight * 0.7 ? 'start' : 'center', behavior: 'instant' }); }
      const zoom = (document.documentElement as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom ?? 1;
      const W = innerWidth / zoom;
      const H = innerHeight / zoom;
      const r = el?.getBoundingClientRect();
      const x = r ? Math.max(6, r.left / zoom - 6) : 0;
      const y = r ? Math.max(6, r.top / zoom - 6) : 0;
      const next = r && r.width && r.bottom > 0 && r.top < innerHeight ? { x, y, w: Math.min(W - 6, r.right / zoom + 6) - x, h: Math.min(H - 6, r.bottom / zoom + 6) - y } : null;
      const size = card.current;
      const key = `${JSON.stringify(next)}${size?.offsetWidth}x${size?.offsetHeight}x${W}x${H}`;
      if (key === last || !size) return;
      last = key;
      setBox(next);
      setSpot(place(next, size.offsetWidth, size.offsetHeight, W, H));
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [stop, scope]);
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    if (e.key === 'ArrowRight' && at >= 0) setAt(Math.min(stops.length - 1, at + 1));
    if (e.key === 'ArrowLeft' && at >= 0) setAt(Math.max(0, at - 1));
  };
  return createPortal(
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title" onKeyDown={key}>
      <div className="tour-hole" data-empty={!box || undefined} style={box ? { left: box.x, top: box.y, width: box.w, height: box.h } : undefined} />
      <div className="tour-card" ref={card} data-list={at < 0 || undefined} style={spot}>
        <Banner icon="compass" />
        <header><small>{stop ? `${at + 1} of ${stops.length}` : 'Guide'}</small><button type="button" className="icon-button" aria-label="Close the guide" onClick={onClose}><Icon name="close" /></button></header>
        {stop ? <div aria-live="polite"><h2 id="tour-title">{stop.title}</h2><p>{stop.text}</p></div>
          : <><h2 id="tour-title">Don’t know your way?</h2><p>Take the whole tour, or jump to one part.</p><ol role="list">{stops.map((s, i) => <li key={s.title}><button type="button" onClick={() => setAt(i)}><i>{i + 1}</i>{s.title}</button></li>)}</ol></>}
        {stop && <div className="tour-dots" aria-hidden="true">{stops.map((s, i) => <i key={s.title} data-on={i <= at || undefined} />)}</div>}
        <footer>{stop ? <><button type="button" className="quiet" onClick={() => setAt(-1)}>All steps</button><div className="row">{at > 0 && <button type="button" onClick={() => setAt(at - 1)}>Back</button>}<button type="button" className="primary" data-first onClick={() => (at === stops.length - 1 ? onClose() : setAt(at + 1))}>{at === stops.length - 1 ? 'Done' : 'Next'}</button></div></>
          : <button type="button" className="primary" data-first onClick={() => setAt(0)}>Start from the beginning</button>}</footer>
      </div>
    </div>, document.body);
}
export function TourButton({ stops, scope, onView }: { readonly stops: readonly Stop[]; readonly scope: () => HTMLElement | null; readonly onView?: (v: View) => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (asked) { asked = false; setOpen(true); } }, []);
  return <><button type="button" className="tour-button" aria-label="Don’t know your way?" aria-haspopup="dialog" onClick={() => setOpen(true)}><Icon name="compass" size={16} /><span>Don’t know your way?</span></button>{open && <Guide stops={stops} scope={scope} onView={onView} onClose={() => setOpen(false)} />}</>;
}

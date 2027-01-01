import { useEffect, useMemo, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { Shell } from '../modules/Shell.tsx';
import type { Place } from '../modules/nav.tsx';
import type { View } from '../shop/assist.ts';
import { DEMO_PEOPLE } from '../shop/seed.ts';
import { useDb } from '../shop/store.ts';
import { Segments } from '../ui/fields.tsx';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { InkField } from '../ui/InkField.tsx';
import { still } from '../ui/Mark.tsx';

const DOORS: readonly { readonly id: string; readonly view: View; readonly icon: IconName; readonly label: string }[] = [
  { id: 'demo-mara', view: 'new', icon: 'plus', label: 'Order' }, { id: 'demo-ines', view: 'home', icon: 'chart', label: 'Run the shop' },
  { id: 'demo-theo', view: 'home', icon: 'press', label: 'Work the press' }, { id: 'demo-mara', view: 'latch', icon: 'spark', label: 'Ask Latch' },
];
const WHO = [{ value: 'demo-mara', label: 'Mara, customer' }, { value: 'demo-ines', label: 'Ines, shop' }, { value: 'demo-theo', label: 'Theo, press' }] as const;
type Who = (typeof WHO)[number]['value'];
const COLS = 16;
const ROWS = 9;
/** The real app, running inside the page. What happens here shows up in the full app too. */
export function Demo({ onEnter }: { readonly onEnter: (id: string) => void }) {
  const { people } = useDb();
  const [who, setWho] = useState<Who | null>(null);
  const [place, setPlace] = useState<Place>({ view: 'home' });
  const veil = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const me = people.find((p) => p.id === who) ?? DEMO_PEOPLE.find((p) => p.id === who);
  const turning = useRef<gsap.core.Timeline | null>(null);
  useEffect(() => () => { turning.current?.kill(); }, []);
  /** Ink squares close over the frame, the person changes behind them, then they clear. */
  const change = (next: Who | null, to: Place) => {
    const swap = () => { setWho(next); setPlace(to); };
    if (still() || !veil.current) { swap(); return; }
    turning.current?.kill();
    const cells = veil.current.children;
    const stagger = { grid: [ROWS, COLS] as [number, number], from: 'center' as const, amount: 0.34 };
    turning.current = gsap.timeline().set(veil.current, { display: 'grid' }).fromTo(cells, { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1.02, duration: 0.16, stagger, ease: 'power2.out' }).add(swap).to(cells, { opacity: 0, scale: 0.4, duration: 0.22, stagger, ease: 'power2.in' }, '+=0.06').set(veil.current, { display: 'none' });
  };
  const leave = useMemo(() => () => change(null, { view: 'home' }), []);
  const go = (view: View, arg?: string) => setPlace({ view, arg });
  return (
    <section className="demo" id="demo" aria-label="Try Latch" data-reveal>
      {me && <div className="demo-bar"><Segments label="Who you are" value={who!} options={WHO} onChange={(id) => change(id, { view: 'home' })} /><div className="row"><button type="button" onClick={() => onEnter(me.id)}>Full screen <Icon name="arrow" size={16} /></button><button type="button" className="icon-button" aria-label="Close the demo" onClick={leave}><Icon name="close" /></button></div></div>}
      <div className="demo-frame" ref={frame} data-open={me ? true : undefined}>
        {me ? <Shell me={me} place={place} onGo={go} onLeave={leave} framed />
          : <><InkField mode="pixel" ink="Teal" /><div className="demo-door"><h2>Try Latch, right here</h2><p>Order as Mara, run the shop as Ines, or work the press as Theo. All three are invented and share one shop.</p>
            <div>{DOORS.map((d, i) => <button key={d.label} type="button" className={i ? '' : 'primary'} onClick={() => change(d.id as Who, { view: d.view })}><Icon name={d.icon} /> {d.label}</button>)}</div></div></>}
        <div className="veil" ref={veil} aria-hidden="true">{Array.from({ length: COLS * ROWS }, (_, i) => <i key={i} />)}</div>
      </div>
    </section>
  );
}

import { useMemo, useState } from 'react';
import { insight } from '../analytics/insight.ts';
import { pressPlan } from '../shop/plan.ts';
import { INK_NAMES, PRODUCTS, productOf } from '../shop/catalog.ts';
import { inkNow, stageOf } from '../shop/run.ts';
import { DEMO_PEOPLE } from '../shop/seed.ts';
import { useDb } from '../shop/store.ts';
import type { Shape } from '../shop/types.ts';
import { InkPicker, Swatch } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { InkField } from '../ui/InkField.tsx';
import { Brand } from '../ui/Mark.tsx';
import { useEnter, useReveal } from '../ui/motion.ts';
import { Viewer } from '../ui/Product.tsx';
import { ThemeButton } from '../ui/Theme.tsx';
import { STAGE_NAMES } from '../shop/catalog.ts';
import { Demo } from './Demo.tsx';
import { Proof, totals } from './Proof.tsx';

const SHOWN: readonly Shape[] = ['poster', 'tote', 'mug', 'tee', 'box', 'banner'];
export function Landing({ onEnter }: { readonly onEnter: (id: string) => void }) {
  const db = useDb();
  const [ink, setInk] = useState('Coral');
  const [shape, setShape] = useState<Shape>('poster');
  const hero = useEnter<HTMLElement>();
  const page = useReveal<HTMLDivElement>();
  const [now] = useState(() => Date.now());
  const numbers = useMemo(() => {
    const t = totals();
    const f = insight(now).forecast!;
    const p = pressPlan(db, DEMO_PEOPLE.find((x) => x.role === 'shop')!, now);
    return { latch: t[0]!, blind: t[1]!, f, saved: Math.max(0, p.fifo.wash - p.smart.wash), jobs: p.smart.slots.length };
  }, [db, now]);
  // This page is open to anyone at this screen, so it shows invented customers only.
  const strip = db.orders.filter((o) => o.customer === 'walk-in' || DEMO_PEOPLE.some((p) => p.id === o.customer)).slice(0, 12);
  return (
    <div className="landing" ref={page}>
      <nav className="site-nav" aria-label="Main"><Brand /><div className="links"><a href="#proof">The problem</a><a href="#numbers">Numbers</a><a href="#lab">Replay lab</a></div><div className="row"><ThemeButton /><a className="button primary" href="#enter">Open Latch</a></div></nav>
      <main id="main" tabIndex={-1}>
        <header className="hero" ref={hero}>
          <InkField ink={ink} mode="flute" />
          <div className="hero-words"><h1 data-in>Change your mind.<br />Print it once.</h1><p data-in>Latch runs a print shop where a lost reply never becomes a second bill.</p><div className="row" data-in><a className="button primary big" href="#demo">Try it here</a><a className="button glass big" href="#new">Create a profile</a></div></div>
          <Viewer shape={shape} ink={ink} label="Night Market" />
          <div className="hero-tools" data-in><fieldset className="shapes"><legend className="sr-only">Product</legend>{SHOWN.map((s) => <label key={s}><input type="radio" name="hero-shape" checked={s === shape} onChange={() => setShape(s)} /><Icon name={s} size={22} /><span>{productOf(s).name}</span></label>)}</fieldset><InkPicker label="Ink" value={ink} inks={INK_NAMES} onChange={setInk} /></div>
        </header>
        <div className="strip" aria-label="Jobs in the demo shop"><div>{[0, 1].map((k) => <ul key={k} role="list" aria-hidden={k ? true : undefined}>{strip.map((o) => <li key={o.id}><b><Swatch ink={inkNow(o, now)} />{o.label}</b><small>{STAGE_NAMES[stageOf(o, now)]}</small></li>)}</ul>)}</div></div>
        <Demo onEnter={onEnter} />
        <Proof />
        <section className="numbers" id="numbers">
          <h2 data-reveal>Worked out in your browser, just now</h2>
          <div>
            <article data-reveal data-big><InkField ink="Lime" mode="pixel" /><strong>{numbers.latch.twice}</strong><p>double prints by Latch across {numbers.latch.runs} lost-reply scenarios. Sending again at once caused {numbers.blind.twice}.</p></article>
            <article data-reveal><strong>{Math.round(numbers.f.error * 100)}%</strong><p>typical daily miss of the sales forecast, against {Math.round(numbers.f.naiveError * 100)}% for copying last week.</p></article>
            <article data-reveal><strong>{numbers.saved}<small>min</small></strong><p>of ink washing avoided by reordering {numbers.jobs} waiting jobs.</p></article>
            <article data-reveal><strong>{PRODUCTS.length * INK_NAMES.length}</strong><p>product and ink pairs, each shown in 3D before you order.</p></article>
          </div>
          <p className="muted small">The sales history is generated demo data. Three scenarios come from the HackOrbit brief; the rest were added here.</p>
        </section>
        <section className="doors" data-reveal><h2>Pick a side of the counter</h2><ul role="list">{DEMO_PEOPLE.filter((p) => ['demo-mara', 'demo-ines', 'demo-theo'].includes(p.id)).map((p, i) => <li key={p.id}><button type="button" onClick={() => onEnter(p.id)}><InkField ink={['Coral', 'Violet', 'Sky'][i]!} mode="flute" /><b>{p.name}</b><span>{['Orders, changes their mind, tracks it', 'Sells, stocks, plans, answers', 'Prints, and tells Latch what happened'][i]}</span><Icon name="arrow" size={22} /></button></li>)}</ul></section>
      </main>
      <footer className="site-footer"><Brand /><p>HackOrbit 2027. Simulated orders and payments.</p><a href="https://github.com/k00617500/global-hack" rel="noreferrer">Source</a></footer>
    </div>
  );
}

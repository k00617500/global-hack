import { useMemo, useState, type ReactNode } from 'react';
import { benchSchedule, benchStrategies } from '../analytics/bench.ts';
import { insight } from '../analytics/insight.ts';
import { LANDING_TOUR } from '../data/tour.ts';
import { Replay } from '../modules/Replay.tsx';
import { Face } from '../modules/Shell.tsx';
import { INK_NAMES, PRODUCTS } from '../shop/catalog.ts';
import { DEMO_PEOPLE } from '../shop/seed.ts';
import { useDb } from '../shop/store.ts';
import { BuiltWith } from '../ui/BuiltWith.tsx';
import { Icon } from '../ui/Icon.tsx';
import { InkField } from '../ui/InkField.tsx';
import { Brand } from '../ui/Mark.tsx';
import { useCount, useEnter, useReveal } from '../ui/motion.ts';
import { SoundButton } from '../ui/Sound.tsx';
import { TourButton } from '../ui/Tour.tsx';
import { PressTest } from './PressTest.tsx';
import { Demo } from './Demo.tsx';

const SIDES: readonly (readonly [string, string])[] = [['demo-mara', 'Orders, changes their mind, tracks it'], ['demo-ines', 'Sells, stocks, plans, answers'], ['demo-theo', 'Prints, and tells Klərvoians what happened']];
const whole = () => document.body;

function Tile({ tone, value, unit, big, children }: { readonly tone: 'leaf' | 'lagoon' | 'dusk' | 'sea'; readonly value: number; readonly unit?: string; readonly big?: boolean; readonly children: ReactNode }) {
  const count = useCount(value);
  return <article data-reveal data-move={big ? 'left' : 'zoom'} data-big={big || undefined} data-tone={tone}><InkField tone={({ leaf: 'apple', dusk: 'blue', lagoon: 'teal', sea: 'sea' } as const)[tone]} /><strong><span ref={count}>{value}</span>{unit && <small>{unit}</small>}</strong><p>{children}</p></article>;
}
export function Landing({ onEnter }: { readonly onEnter: (id: string) => void }) {
  const db = useDb();
  const hero = useEnter<HTMLElement>();
  const page = useReveal<HTMLDivElement>();
  const [now] = useState(() => Date.now());
  const scores = useMemo(() => benchStrategies(200, 7), []);
  const numbers = useMemo(() => {
    const q = benchSchedule(200, 7);
    return { f: insight(now).forecast!, saved: Math.round((1 - q.washSmart / q.washFifo) * 100), queues: q.queues };
  }, [db, now]);
  const latch = scores.find((s) => s.strategy === 'Klərvoians')!;
  const blind = scores.find((s) => s.strategy === 'Blind retry')!;
  return (
    <div className="landing" ref={page}>
      <nav className="site-nav" aria-label="Main"><div><Brand /><div className="links"><a href="#print">Test a print</a><a href="#proof">The problem</a><a href="#numbers">Numbers</a><a href="#lab">Replay lab</a><a href="#about">About</a></div><div className="row"><SoundButton /><TourButton stops={LANDING_TOUR} scope={whole} /><a className="button primary" href="#enter">Open<span className="long"> Klərvoians</span></a></div></div></nav>
      <main id="main" tabIndex={-1}>
        <header className="hero" ref={hero}><InkField />
          <div className="hero-words"><h1 data-in data-move="zoom">Change your mind.<br />Print it once.</h1><p data-in>Klərvoians runs a print shop where a lost reply never becomes a second bill.</p><div className="row" data-in><a className="button primary big" href="#demo">Try it here</a><a className="button big" href="#new">Create a profile</a></div></div>
        </header>
        <BuiltWith />
        <PressTest onOpen={onEnter} />
        <Demo onEnter={onEnter} />
        <div className="landing-proof" id="proof" data-reveal><Replay landing /></div>
        <section className="numbers" id="numbers">
          <h2 data-reveal>Worked out in your browser, just now</h2>
          <div>
            <Tile tone="leaf" big value={latch.twice}>double prints by Klərvoians across {latch.runs} shops that lose replies. Sending again at once caused {blind.twice}.</Tile>
            <Tile tone="dusk" value={Math.round(numbers.f.error * 100)} unit="%">typical daily miss of the sales forecast, against {Math.round(numbers.f.naiveError * 100)}% for copying last week.</Tile>
            <Tile tone="lagoon" value={numbers.saved} unit="%">less ink washing than first come, first served, across {numbers.queues} invented queues.</Tile>
            <Tile tone="sea" value={PRODUCTS.length * INK_NAMES.length}>product and ink pairs, each shown on a mockup before you order.</Tile>
          </div>
          <p className="muted small">The shops and the sales history are generated. Nothing here is a real customer.</p>
        </section>
        <section className="doors" data-reveal><h2>Pick a side of the counter</h2><ul role="list">{SIDES.map(([id, what]) => { const p = DEMO_PEOPLE.find((x) => x.id === id)!; return <li key={id}><button type="button" onClick={() => onEnter(id)}><Face person={p} size={52} /><b>{p.name}</b><span>{what}</span><Icon name="arrow" size={20} /></button></li>; })}</ul></section>
      </main>
      <footer className="site-footer"><Brand /><p>Made for HackOrbit 2027. Orders and payments are simulated.</p><span className="row"><a href="#about">About the app and us</a><a href="https://github.com/k00617500/global-hack" rel="noreferrer">Source</a></span></footer>
    </div>
  );
}

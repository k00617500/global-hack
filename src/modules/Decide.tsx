import { useMemo, useState } from 'react';
import { curveNow, factsOf, price, ROUND, type Facts, type Priced } from '../analytics/decide.ts';
import { WORLD } from '../analytics/learn.ts';
import { ordersFor, clockText } from '../shop/access.ts';
import { money } from '../shop/catalog.ts';
import { frameOf, runOf } from '../shop/run.ts';
import { useNow } from '../shop/store.ts';
import type { Order } from '../shop/types.ts';
import { Kpi, Kpis, Ring, Steps } from '../ui/charts.tsx';
import { Empty, Segments } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { useDesk } from './nav.tsx';

const pct = (n: number) => `${Math.round(n * 100)}%`;
const STATES = { unknown: 'No word from the press', queued: 'Queued at the press', started: 'On the press', dead: 'Will not print, for certain' } as const;

/** Each choice with what it would cost on average. A forbidden choice keeps its price, so the rule can be seen at work. */
function Choices({ p }: { readonly p: Priced }) {
  const top = Math.max(1, ...p.options.map((o) => o.cost));
  return (
    <ul className="choices" role="list">{p.options.map((o) => (
      <li key={o.id} data-best={o.id === p.best.id || undefined} data-off={!o.allowed || undefined}>
        <Icon name={o.allowed ? (o.id === p.best.id ? 'check' : 'minus') : 'lock'} />
        <div><b>{o.name}</b><small>{o.why}</small><i aria-hidden="true"><u style={{ width: `${(o.cost / top) * 100}%` }} /></i></div>
        <span><strong>{money(o.cost)}</strong><small>expected loss</small></span>
      </li>))}</ul>
  );
}
function Variables({ f, p }: { readonly f: Facts; readonly p: Priced }) {
  const rows: readonly (readonly [string, string, string])[] = [
    ['Press record', STATES[f.state], 'Only the press’s own final word can change this'],
    ['Time left to change', clockText(f.left), 'Until the press closes its queue'],
    ['Chance it has started', pct(p.started), 'From how long past orders waited'],
    ['Cancel takes', `${f.round} s`, 'Until the press gives a final answer'],
    ['Chance the change works', pct(p.caught), 'Cancel agreed, in time, before the press starts'],
    ['Cost of a second batch', money(f.cost), 'Paid in full if both print'],
  ];
  return <dl className="facts">{rows.map(([k, v, n]) => <div key={k}><dt>{k}</dt><dd>{v}<small>{n}</small></dd></div>)}</dl>;
}
/** Shown on an order while it is at the press. */
export function Why({ order, now }: { readonly order: Order; readonly now: number }) {
  const f = factsOf(order, now);
  const curve = useMemo(() => curveNow(now), [Math.floor(now / 60_000)]);
  if (!f) return null;
  const p = price(f, curve);
  return (
    <details className="panel why" data-in>
      <summary><Icon name="idea" /><span><b>Why Klərvoians does this</b><small>{p.best.name} loses the least of what is allowed</small></span><Icon name="down" /></summary>
      <Variables f={f} p={p} />
      <Choices p={p} />
      <p className="muted small">These prices explain. They never decide: the rules lock a choice before its price is looked at.</p>
    </details>
  );
}
function Slider({ label, value, min, max, step = 1, show, set }: { readonly label: string; readonly value: number; readonly min: number; readonly max: number; readonly step?: number; readonly show: string; readonly set: (n: number) => void }) {
  return <label className="slider"><span>{label}<b>{show}</b></span><input type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} /></label>;
}
export function Decide() {
  const { db, me, go } = useDesk();
  const now = useNow();
  const live = ordersFor(db, me).filter((o) => factsOf(o, now));
  const curve = useMemo(() => curveNow(now), [Math.floor(now / 60_000)]);
  const [state, setState] = useState<Facts['state']>('queued');
  const [elapsed, setElapsed] = useState(18);
  const [left, setLeft] = useState(102);
  const [cost, setCost] = useState(240);
  const [worth, setWorth] = useState(65);
  const facts: Facts = { state, elapsed, left, cost, worth: worth / 100, round: ROUND, agrees: WORLD.cancels };
  const p = price(facts, curve);
  const again = p.options.find((o) => o.id === 'again' || o.id === 'replace')!;
  return (
    <>
      <header className="page-head" data-in><div><h1>Decisions</h1><p className="muted">Red posters are at the press. The customer now wants navy. What should happen?</p></div></header>
      <Kpis>
        <Kpi name="Klərvoians would" value={p.best.name} note={p.best.why} help="The cheapest choice among those the safety rules allow." />
        <Kpi name="Chance it has started" value={pct(p.started)} note={`${elapsed} s after it was sent`} help="Read from how long past orders waited for the press. Cancelled orders are counted too, so the press does not look faster than it is." />
        <Kpi name="Loss if sent again at once" value={money(again.cost)} note={again.allowed ? 'Safe now, the first is dead' : 'Locked by the rules'} tone={again.allowed ? undefined : 'bad'} help="What ordering navy without waiting for proof would lose on average." />
      </Kpis>
      <div className="grid">
        <section className="panel" data-in data-span="5"><header className="panel-head"><h3>Change the situation</h3><span className="clock-ring"><Ring left={left} total={180}>{clockText(left)}</Ring></span></header>
          <Segments label="What the press said" value={state} options={[{ value: 'unknown', label: 'Nothing' }, { value: 'queued', label: 'Queued' }, { value: 'started', label: 'Started' }, { value: 'dead', label: 'Dead' }]} onChange={setState} />
          <Slider label="Time left to change" value={left} min={0} max={180} show={clockText(left)} set={setLeft} />
          <Slider label="Since it was sent" value={elapsed} min={0} max={240} show={clockText(elapsed)} set={setElapsed} />
          <Slider label="Price of the order" value={cost} min={20} max={1000} step={10} show={money(cost)} set={setCost} />
          <Slider label="How much the change matters" value={worth} min={0} max={100} step={5} show={`${worth}%`} set={setWorth} />
          <button type="button" className="quiet" onClick={() => { setState('queued'); setElapsed(18); setLeft(102); setCost(240); setWorth(65); }}><Icon name="reset" /> Back to the 09:01:18 request</button>
        </section>
        <section className="panel" data-in data-span="7"><h3>What each choice would lose</h3><Choices p={p} /><Variables f={facts} p={p} /></section>
        <section className="panel" data-in data-span="6"><h3>How long an order waits before the press starts</h3><p className="muted small">Half have started after {curve.median === null ? 'longer than measured' : clockText(curve.median)}. From {curve.n} past orders in the demo shop.</p><Steps points={curve.points} max={300} /></section>
        <section className="panel" data-in data-span="6"><h3>At the press now</h3>
          {!live.length && <Empty icon="press" title="No order is at the press" />}
          <ul className="alerts" role="list">{live.map((o) => { const f = factsOf(o, now)!; return <li key={o.id}><button type="button" onClick={() => go('order', o.id)}><Icon name="press" /><span>{o.label}<small>{frameOf(runOf(o, now)!).decision.reason}</small></span><span className="muted">{clockText(f.left)}</span></button></li>; })}</ul></section>
      </div>
    </>
  );
}

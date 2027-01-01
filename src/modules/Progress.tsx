import { useMemo, useState } from 'react';
import { benchReading, benchSchedule, benchStrategies, efficiency } from '../analytics/bench.ts';
import { insight } from '../analytics/insight.ts';
import { decisions, guarded, planEfficiency, punctual } from '../analytics/kpis.ts';
import { ordersFor, timeOf } from '../shop/access.ts';
import { money } from '../shop/catalog.ts';
import { gateOf, pressPlan } from '../shop/plan.ts';
import { stageOf } from '../shop/run.ts';
import { useNow } from '../shop/store.ts';
import { Bars, Figure, Kpi, Kpis, Spark } from '../ui/charts.tsx';
import { Segments } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { useDesk } from './nav.tsx';
import { Replay } from './Replay.tsx';

const GOALS: Readonly<Record<string, string>> = { switch: 'change to', keep: 'keep it', stop: 'stop', clarify: 'ask first', talk: 'just talk' };
const plain = (s: string) => { const [goal = '', ink] = s.split(' '); return `${GOALS[goal] ?? goal}${ink ? ` ${ink.toLowerCase()}` : ''}`; };
const pct = (n: number) => `${Math.round(n * 100)}%`;
const VERDICTS = { start: ['check', 'Clear to print'], pause: ['pause', 'Paused'], wait: ['clock', 'Waits its turn'] } as const;

function Live() {
  const { db, me, go } = useDesk();
  const now = useNow();
  const mine = ordersFor(db, me);
  const g = guarded(mine, now);
  const plan = pressPlan(db, me, now);
  const time = punctual(mine);
  const data = insight(now);
  const log = decisions(mine, now).slice(0, 8);
  const gates = mine.filter((o) => stageOf(o, now) === 'queued').map((o) => ({ o, gate: gateOf(db, o, now) }));
  const late = data.days.slice(-28);
  return (
    <>
      <Kpis>
        <Kpi name="Press efficiency" value={pct(planEfficiency(plan.smart))} note={`Printing time out of printing and washing. ${pct(planEfficiency(plan.fifo))} in arrival order`} />
        <Kpi name="Duplicate batches" value={String(g.twice)} note={`${g.batches} ${g.batches === 1 ? 'batch' : 'batches'} printed from ${g.orders} live orders`} tone={g.twice ? 'bad' : undefined} />
        <Kpi name="Double prints avoided" value={String(g.blind)} note={g.compared ? `Sending again at once would have doubled ${g.blind} of these ${g.compared}. ${money(g.saved, false)} saved` : 'Counts from your first live order'} />
        <Kpi name="On time" value={time.share === undefined ? pct(data.onTime) : pct(time.share)} note={time.share === undefined ? 'Demo history, last 30 days' : `${time.done} printed in this browser`}><Spark label="Late orders by day" values={late.map((d) => d.late)} names={late.map((d) => new Date(d.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))} format={(n) => `${n} late`} /></Kpi>
      </Kpis>
      <div className="grid">
        <section className="panel" data-in data-span="6"><h3>May it print?</h3><p className="muted small">Klərvoians checks these for every waiting job, every second.</p>
          {gates.length ? <ul className="verdicts" role="list">{gates.slice(0, 8).map(({ o, gate }) => <li key={o.id}><Icon name={VERDICTS[gate.verdict][0]} /><div><b>{o.label}</b><small>{gate.reason}</small></div><button type="button" className="quiet" onClick={() => go('order', o.id)}>{VERDICTS[gate.verdict][1]}</button></li>)}</ul> : <p className="muted">No job is waiting.</p>}</section>
        <section className="panel" data-in data-span="6"><h3>Latest decisions on live orders</h3><p className="muted small">Each one cites what the press has confirmed, not a guess.</p>
          {log.length ? <ul className="verdicts" role="list">{log.map((d) => <li key={d.order.id}><Icon name={d.decision.action === 'ask' ? 'chat' : 'spark'} /><div><b>{d.order.label}</b><small>{d.decision.reason}</small></div><button type="button" className="quiet" onClick={() => go('order', d.order.id)}>{timeOf(d.at)}</button></li>)}</ul> : <p className="muted">Decisions appear when a customer sends an order.</p>}</section>
      </div>
    </>
  );
}
function Benchmarks() {
  const now = useNow();
  const [seed, setSeed] = useState(7);
  const [all, setAll] = useState(false);
  const scores = useMemo(() => benchStrategies(200, seed), [seed]);
  const queues = useMemo(() => benchSchedule(40, seed), [seed]);
  const reading = useMemo(() => benchReading(), []);
  const f = insight(now).forecast!;
  const latch = scores[0]!;
  const head = ['Way of working', 'Printed twice', 'Change missed', 'Ended clean', 'Questions asked', 'Spent on second prints'];
  const rows = scores.map((s) => ({ name: s.strategy, cells: [s.twice, s.missed, s.clean, s.asked, money(s.wasted, false)].map(String) }));
  const shown = all ? reading.rows : reading.rows.slice(0, 10);
  return (
    <>
      <div className="tools" data-in><p className="muted">These run in your browser, on invented shops that lose, delay and repeat replies.</p><button type="button" onClick={() => setSeed(seed + 1)}><Icon name="reset" /> Run on 200 new shops</button></div>
      <Kpis>
        <Kpi name="Klərvoians printed twice" value={`${latch.twice} of ${latch.runs}`} note={`Sending again at once: ${scores.find((s) => s.strategy === 'Blind retry')!.twice}`} tone={latch.twice ? 'bad' : undefined} />
        <Kpi name="Ended clean" value={pct(latch.clean / latch.runs)} note="Exactly one preferred batch, in time" />
        <Kpi name="Messages read right" value={`${reading.right} of ${reading.rows.length}`} note={`Acted alone on ${reading.alone}, wrongly on ${reading.wrong}`} tone={reading.wrong ? 'bad' : undefined} />
        <Kpi name="Press efficiency" value={pct(efficiency(queues.work, queues.washSmart))} note={`${pct(efficiency(queues.work, queues.washFifo))} in arrival order, ${queues.queues} queues`} />
      </Kpis>
      <div className="grid">
        <div data-in data-span="6"><Figure title="Jobs printed twice" note={`Out of ${latch.runs}. Lower is better.`} head={head} rows={rows}><Bars format={String} rows={scores.map((s) => ({ name: s.strategy, value: s.twice, b: s.strategy !== 'Klərvoians' }))} /></Figure></div>
        <div data-in data-span="6"><Figure title="Changes missed" note="The customer asked in time and the press could still have done it." head={head} rows={rows}><Bars format={String} rows={scores.map((s) => ({ name: s.strategy, value: s.missed, b: s.strategy !== 'Klərvoians' }))} /></Figure></div>
        <div data-in data-span="4"><Figure title="Minutes washing" head={['Order of work', 'Minutes']} rows={[{ name: 'Klərvoians’s order', cells: [String(queues.washSmart)] }, { name: 'As they arrived', cells: [String(queues.washFifo)] }]}><Bars format={(n) => String(Math.round(n))} rows={[{ name: 'Klərvoians’s order', value: queues.washSmart }, { name: 'As they arrived', value: queues.washFifo, b: true }]} /></Figure></div>
        <div data-in data-span="4"><Figure title="Minutes late" head={['Order of work', 'Minutes']} rows={[{ name: 'Klərvoians’s order', cells: [String(Math.round(queues.lateSmart))] }, { name: 'As they arrived', cells: [String(Math.round(queues.lateFifo))] }]}><Bars format={(n) => String(Math.round(n))} rows={[{ name: 'Klərvoians’s order', value: queues.lateSmart }, { name: 'As they arrived', value: queues.lateFifo, b: true }]} /></Figure></div>
        <div data-in data-span="4"><Figure title="Forecast miss per day" note={`Tested on ${f.tested} unseen days. Chosen method: ${f.model}.`} head={['Method', 'Miss']} rows={[{ name: 'Holt–Winters', cells: [pct(f.error)] }, { name: 'Same day last week', cells: [pct(f.naiveError)] }]}><Bars format={pct} rows={[{ name: 'Holt–Winters', value: f.error }, { name: 'Same day last week', value: f.naiveError, b: true }]} /></Figure></div>
        <section className="panel" data-in><header className="panel-head"><h3>What Klərvoians makes of real sentences</h3><button type="button" className="quiet" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${reading.rows.length}`}</button></header>
          <p className="muted small">It acts alone only when the words are plain. Anything else pauses the job and asks. We wrote these sentences ourselves, so treat this as a regression test, not as proof for every wording.</p>
          <div className="phrases"><table><thead><tr><th scope="col">Message</th><th scope="col">Klərvoians read</th><th scope="col">Then</th></tr></thead><tbody>{shown.map((r) => <tr key={r.text}><th scope="row">“{r.text}”</th><td>{plain(r.got)}{!r.right && <small className="error"> should be {plain(r.want)}</small>}</td><td>{r.got === 'talk' ? 'Passed on' : r.acted ? 'Did it' : 'Asked first'}</td></tr>)}</tbody></table></div></section>
      </div>
    </>
  );
}
export function Progress() {
  const [tab, setTab] = useState<'live' | 'bench' | 'replay'>('live');
  return (
    <>
      <header className="page-head" data-in><h1>Progress</h1><Segments label="Report" value={tab} options={[{ value: 'live', label: 'This shop' }, { value: 'bench', label: 'Benchmarks' }, { value: 'replay', label: 'Replay' }]} onChange={setTab} /></header>
      {tab === 'live' ? <Live /> : tab === 'bench' ? <Benchmarks /> : <Replay />}
    </>
  );
}

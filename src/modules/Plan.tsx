import { useState } from 'react';
import { planEfficiency } from '../analytics/kpis.ts';
import type { Slot } from '../analytics/schedule.ts';
import { ordersFor } from '../shop/access.ts';
import { SHOP } from '../shop/catalog.ts';
import { armedLeft, gateOf, pressPlan } from '../shop/plan.ts';
import { stageOf } from '../shop/run.ts';
import { arm, change, saveShop, useNow } from '../shop/store.ts';
import { Bars, Figure, Kpi, Kpis } from '../ui/charts.tsx';
import { inkFill, once, Segments, Swatch, Toggle } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { NextStart } from './Home.tsx';
import { useDesk } from './nav.tsx';

export function Plan() {
  const { db, me, go } = useDesk();
  const now = useNow();
  const [mode, setMode] = useState<'smart' | 'fifo'>('smart');
  const both = pressPlan(db, me, now);
  const shown = both[mode];
  const end = Math.max(1, both.smart.slots.at(-1)?.end ?? 1, both.fifo.slots.at(-1)?.end ?? 1);
  const label = (s: Slot) => db.orders.find((o) => o.id === s.id)?.label ?? s.id;
  const clock = (m: number) => new Date(now + m * 60_000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const late = (s: Slot) => s.end > s.due;
  const first = db.orders.find((o) => o.id === both.smart.slots[0]?.id);
  const may = first && gateOf(db, first, now);
  const paused = ordersFor(db, me).filter((o) => stageOf(o, now) === 'queued').map((o) => ({ o, gate: gateOf(db, o, now) })).filter((x) => x.gate.verdict === 'pause');
  const inks = [...new Set(both.smart.slots.map((s) => s.ink))].map((i) => ({ name: i, value: both.smart.slots.filter((s) => s.ink === i).reduce((n, s) => n + s.minutes, 0) })).sort((a, b) => b.value - a.value);
  const pct = (p: typeof shown) => Math.round(planEfficiency(p) * 100);
  const against = mode === 'smart' ? 'in arrival order' : 'in Klərvoians’s order';
  const other = mode === 'smart' ? both.fifo : both.smart;
  return (
    <>
      <header className="page-head" data-in><h1>Press plan</h1><Segments label="Order of work" value={mode} options={[{ value: 'smart', label: 'Klərvoians’s order' }, { value: 'fifo', label: 'As they arrived' }]} onChange={setMode} /></header>
      <Kpis>
        <Kpi name="Press efficiency" value={`${pct(shown)}%`} note={`${pct(other)}% ${against}`} />
        <Kpi name="Ink washes" value={`${Math.round(shown.wash)} min`} note={`${Math.round(other.wash)} ${against}`} />
        <Kpi name="Time late" value={`${Math.round(shown.late)} min`} note={`${Math.round(other.late)} ${against}`} tone={shown.late > 0 ? 'bad' : undefined} />
        <Kpi name="Press done" value={shown.slots.length ? clock(shown.slots.at(-1)!.end) : 'Free'} note={`${shown.slots.length} jobs clear to print`} />
      </Kpis>
      <div className="stack"><NextStart />
        {me.role === 'staff' && first && may!.verdict !== 'start' && <div className="gate" data-verdict={may!.verdict} data-in><Icon name="clock" /><div><b>{first.label}</b><small>{may!.reason}</small></div></div>}
        <section className="panel gantt" data-in aria-label="Jobs in order">
          {shown.slots.map((s, i) => (
            <button key={s.id} type="button" className="slot" onClick={() => go('order', s.id)}>
              <span><b>{label(s)}</b><small>{clock(s.start)}, {s.minutes} min{s.wash ? `, after a ${s.wash} min wash` : i ? ', no wash' : ''}</small></span>
              <span className="lane"><i className="wash" style={{ left: `${((s.start - s.wash) / end) * 100}%`, width: `${(s.wash / end) * 100}%` }} /><i style={{ ...inkFill(s.ink), left: `${(s.start / end) * 100}%`, width: `${(s.minutes / end) * 100}%` }} /></span>
              <em data-late={late(s) || undefined}>{late(s) ? <><Icon name="alert" size={14} /> Late</> : s.ink}</em>
            </button>))}
          {!shown.slots.length && <p className="empty muted">Nothing is clear to print right now.</p>}
        </section>
        <div className="grid">
          <section className="panel" data-in data-span="6"><h3>Paused jobs</h3>{paused.length ? <ul className="verdicts" role="list">{paused.map(({ o, gate }) => <li key={o.id}><Swatch ink={o.ink} /><div><b>{o.label}</b><small>{gate.reason}</small></div>{gate.code === 'HELD' ? <button type="button" onClick={() => change(o.id, { kind: 'resume' }, me.id)}>Resume</button> : gate.code === 'SHORT' ? <button type="button" onClick={() => go('stock')}>Stock</button> : <button type="button" onClick={() => go('messages', o.id)}>Messages</button>}</li>)}</ul> : <p className="muted">Nothing is paused.</p>}</section>
          <div data-in data-span="6"><Figure title="Press minutes by ink" head={['Ink', 'Minutes']} rows={inks.map((i) => ({ name: i.name, cells: [String(i.value)] }))}><Bars rows={inks} format={(n) => `${n} min`} /></Figure></div>
        </div>
        <section className="panel stack" data-in>
          <Toggle label="Let Klərvoians start the next job" note="When the press has been free for 20 seconds, Klərvoians starts the next clear job. Paused jobs and jobs short of material never start." on={(db.shop ?? SHOP).auto} onChange={(auto) => saveShop({ auto })} />
          {me.role === 'staff' && first && <div><button type="button" className="primary" disabled={may!.verdict !== 'start' || armedLeft(first, now) !== undefined} onClick={once(() => { arm(first.id, me.name); go('order', first.id); })}><Icon name="play" /> Start {first.label} now</button></div>}
          <p className="muted small">Lateness counts ten times more than washing. Times assume one press and a 12 minute wash between inks.</p>
        </section>
      </div>
    </>
  );
}

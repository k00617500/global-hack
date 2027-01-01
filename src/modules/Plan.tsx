import { useState } from 'react';
import type { Slot } from '../analytics/schedule.ts';
import { ordersFor } from '../shop/access.ts';
import { pressPlan } from '../shop/plan.ts';
import { stageOf } from '../shop/run.ts';
import { advance, useNow } from '../shop/store.ts';
import { Empty, inkFill, once, Segments } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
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
  const busy = ordersFor(db, me).some((o) => stageOf(o, now) === 'printing');
  const late = (s: Slot) => s.end > s.due;
  if (!shown.slots.length) return <><header className="page-head"><h1>Press plan</h1></header><Empty icon="plan" title="The queue is empty" /></>;
  return (
    <>
      <header className="page-head" data-in><h1>Press plan</h1><Segments label="Order of work" value={mode} options={[{ value: 'smart', label: 'Latch’s order' }, { value: 'fifo', label: 'First come, first served' }]} onChange={setMode} /></header>
      <div className="compare" data-in>
        {([['Ink washes', 'wash'], ['Minutes late', 'late']] as const).map(([name, k]) => <div key={k}><span>{name}</span><strong>{Math.round(shown[k])} min</strong><small>{mode === 'smart' ? `${Math.round(both.fifo[k])} in arrival order` : `${Math.round(both.smart[k])} in Latch’s order`}</small></div>)}
        <div><span>Press done</span><strong>{clock(shown.slots.at(-1)!.end)}</strong><small>{shown.slots.length} jobs on one press</small></div>
      </div>
      <section className="panel gantt" data-in aria-label="Jobs in order">
        {shown.slots.map((s, i) => (
          <button key={s.id} type="button" className="slot" onClick={() => go('order', s.id)}>
            <span><b>{label(s)}</b><small>{clock(s.start)}, {s.minutes} min{s.wash ? `, after a ${s.wash} min wash` : i ? ', no wash' : ''}</small></span>
            <span className="lane"><i className="wash" style={{ left: `${((s.start - s.wash) / end) * 100}%`, width: `${(s.wash / end) * 100}%` }} /><i style={{ ...inkFill(s.ink), left: `${(s.start / end) * 100}%`, width: `${(s.minutes / end) * 100}%` }} /></span>
            <em data-late={late(s) || undefined}>{late(s) ? <><Icon name="alert" size={14} /> Late</> : s.ink}</em>
          </button>))}
      </section>
      <div className="row" data-in>{me.role === 'staff' && mode === 'smart' && <button type="button" className="primary" disabled={busy} onClick={once(() => advance(both.smart.slots[0]!.id, 'queued'))}><Icon name="play" /> Start {label(both.smart.slots[0]!)}</button>}<p className="muted small">{busy && me.role === 'staff' ? 'Finish the job on the press first. ' : ''}Lateness counts ten times more than washing. Times assume one press and a 12 minute wash between inks.</p></div>
    </>
  );
}

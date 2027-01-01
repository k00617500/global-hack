import { useRemembered } from '../ui/Filter.tsx';
import { useState, type MouseEvent } from 'react';
import { sum } from '../analytics/insight.ts';
import { punctual } from '../analytics/kpis.ts';
import { clockText, dayOf, nameOf, ordersFor, when } from '../shop/access.ts';
import { money, productOf, STAGE_NAMES } from '../shop/catalog.ts';
import { inkNow, runOf, stageOf } from '../shop/run.ts';
import { DAY, midnight } from '../shop/seed.ts';
import { change, useNow } from '../shop/store.ts';
import type { Order, Stage } from '../shop/types.ts';
import { Bars, Figure, Kpi, Kpis, Ring, Spark } from '../ui/charts.tsx';
import { Empty, Segments, Swatch, TextField } from '../ui/fields.tsx';
import { Menu, useToast, type MenuAt } from '../ui/Overlay.tsx';
import { Photo } from '../ui/Product.tsx';
import { linkFor } from './Invoice.tsx';
import { useDesk } from './nav.tsx';

export const StageTag = ({ stage, paused }: { readonly stage: Stage; readonly paused?: boolean }) => <span className="stage-tag" data-stage={paused ? 'paused' : stage}><i aria-hidden="true" />{paused ? 'Paused' : STAGE_NAMES[stage]}</span>;
export function OrderRow({ order }: { readonly order: Order }) {
  const { db, me, go } = useDesk();
  const now = useNow();
  const say = useToast();
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const stage = stageOf(order, now);
  const ink = inkNow(order, now);
  const run = runOf(order, now);
  const left = run ? run.config.duration - run.now : 0;
  const product = productOf(order.product);
  const copy = (text: string, done: string) => void navigator.clipboard.writeText(text).then(() => say(done), () => say('This browser did not allow copying.', 'alert'));
  const open = (e: MouseEvent) => {
    e.preventDefault();
    const waits = stage === 'queued';
    setMenu({ x: e.clientX, y: e.clientY, items: [
      { label: 'Open', icon: 'arrow', run: () => go('order', order.id) },
      ...(order.customer === 'walk-in' ? [] : [{ label: 'Messages', icon: 'chat' as const, run: () => go('messages', order.id) }]), null,
      { label: 'Copy order number', icon: 'copy', run: () => copy(order.id, `${order.id} copied`) },
      { label: 'Copy tracking link', icon: 'share', run: () => copy(linkFor(order, Date.now()), 'Link copied') },
      ...(waits ? [null, ...(order.hold === 'question' ? [] : [order.hold ? { label: 'Resume', icon: 'play' as const, run: () => { if (!change(order.id, { kind: 'resume' }, me.id)) say(`Only ${order.heldBy ? nameOf(db, order.heldBy) : 'the team'} can lift that pause.`, 'alert'); } } : { label: 'Pause', icon: 'pause' as const, run: () => { change(order.id, { kind: 'pause', why: 'person' }, me.id); } }])] : []),
    ] });
  };
  return (
    <li><button type="button" className="order-row" onClick={() => go('order', order.id)} onContextMenu={open}>
      <Photo shape={product.shape} ink={ink} label={order.label} image={db.designs.find((d) => d.id === order.design)?.image} />
      <span className="order-name"><b>{order.label}</b><small>{order.id}{me.role !== 'customer' && `, ${nameOf(db, order.customer)}`}</small></span>
      <span className="order-what"><Swatch ink={ink} />{order.quantity} {product.name.toLowerCase()}</span>
      <StageTag stage={stage} paused={stage === 'queued' && !!order.hold} />
      <span className="order-due">{stage === 'live' && left > 0 ? <Ring left={left} total={run!.config.duration}>{clockText(left)}</Ring> : stage === 'collected' ? 'Done' : when(order.due, now)}</span>
      <b className="order-total">{money(order.total)}</b>
    </button>{menu && <Menu at={menu} onClose={() => setMenu(null)} />}</li>
  );
}
const FILTERS = [{ value: 'open', label: 'Open' }, { value: 'done', label: 'Finished' }, { value: 'all', label: 'All' }] as const;
const FLOW: readonly Stage[] = ['live', 'queued', 'printing', 'ready', 'collected', 'cancelled'];
export function Orders() {
  const { db, me, go } = useDesk();
  const now = useNow();
  const [filter, setFilter] = useRemembered<'open' | 'done' | 'all'>(me.id, 'orders', 'open', ['open', 'done', 'all']);
  const [find, setFind] = useRemembered<string>(me.id, 'orders.find', '');
  const all = ordersFor(db, me);
  const isDone = (o: Order) => ['collected', 'cancelled'].includes(stageOf(o, now));
  const list = all.filter((o) => (filter === 'all' || (filter === 'done') === isDone(o)) && `${o.id} ${o.label} ${nameOf(db, o.customer)} ${inkNow(o, now)}`.toLowerCase().includes(find.trim().toLowerCase()));
  const open = all.filter((o) => !isDone(o));
  const kept = all.filter((o) => stageOf(o, now) !== 'cancelled');
  const days = Array.from({ length: 14 }, (_, i) => midnight(now) - (13 - i) * DAY);
  const stages = FLOW.map((s) => ({ name: STAGE_NAMES[s], value: all.filter((o) => stageOf(o, now) === s).length }));
  const time = punctual(all);
  const late = open.filter((o) => o.due < now && stageOf(o, now) !== 'ready').length;
  return (
    <>
      <header className="page-head" data-in><h1>Orders</h1>{me.role === 'customer' && <button type="button" className="primary" onClick={() => go('new')}>New order</button>}</header>
      <Kpis>
        <Kpi name="Open" value={String(open.length)} note={late ? `${late} past due` : `${open.filter((o) => o.due - now < DAY).length} needed within a day`} tone={late ? 'bad' : undefined}><Spark label="Orders placed by day" values={days.map((d) => all.filter((o) => o.created >= d && o.created < d + DAY).length)} names={days.map(dayOf)} format={(n) => `${n} placed`} /></Kpi>
        <Kpi name="Value of open orders" value={money(sum(open.map((o) => o.total)), false)} note="Simulated payments" />
        <Kpi name="Typical order" value={money(kept.length ? sum(kept.map((o) => o.total)) / kept.length : 0, false)} note={`Average of ${kept.length}`} />
        <Kpi name="Ready in time" value={time.share === undefined ? 'None yet' : `${Math.round(time.share * 100)}%`} note={time.done ? `${time.done} printed in this browser` : 'Counts from the first finished print'} />
      </Kpis>
      <div className="tools" data-in><Segments label="Show" value={filter} options={FILTERS} onChange={setFilter} /><TextField label="Find by name, number or ink" value={find} onChange={setFind} /></div>
      <div className="grid">
        <div data-span="8" data-in>{list.length ? <ul className="order-rows panel" role="list">{list.map((o) => <OrderRow key={o.id} order={o} />)}</ul> : <div className="panel"><Empty icon="box" title={find ? 'Nothing matches' : 'Nothing here yet'} /></div>}</div>
        <div data-span="4" data-in><Figure title="Where they are" head={['Stage', 'Orders']} rows={stages.map((s) => ({ name: s.name, cells: [String(s.value)] }))}><Bars rows={stages} format={String} /></Figure></div>
      </div>
    </>
  );
}

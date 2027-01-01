import { useState } from 'react';
import { clockText, nameOf, ordersFor, when } from '../shop/access.ts';
import { money, productOf, STAGE_NAMES } from '../shop/catalog.ts';
import { inkNow, runOf, stageOf } from '../shop/run.ts';
import { useNow } from '../shop/store.ts';
import type { Order, Stage } from '../shop/types.ts';
import { Empty, Segments, Swatch, TextField } from '../ui/fields.tsx';
import { Photo } from '../ui/Product.tsx';
import { Ring } from '../ui/charts.tsx';
import { useDesk } from './nav.tsx';

export const StageTag = ({ stage }: { readonly stage: Stage }) => <span className="stage-tag" data-stage={stage}><i aria-hidden="true" />{STAGE_NAMES[stage]}</span>;
export function OrderRow({ order }: { readonly order: Order }) {
  const { db, me, go } = useDesk();
  const now = useNow();
  const stage = stageOf(order, now);
  const ink = inkNow(order, now);
  const run = runOf(order, now);
  const left = run ? run.config.duration - run.now : 0;
  return (
    <li><button type="button" className="order-row" onClick={() => go('order', order.id)}>
      <Photo shape={order.product} ink={ink} label={order.label} image={db.designs.find((d) => d.id === order.design)?.image} />
      <span className="order-name"><b>{order.label}</b><small>{order.id}{me.role !== 'customer' && ` · ${nameOf(db, order.customer)}`}</small></span>
      <span className="order-what"><Swatch ink={ink} />{order.quantity} {productOf(order.product).name.toLowerCase()}</span>
      <StageTag stage={stage} />
      <span className="order-due">{stage === 'live' && left > 0 ? <Ring left={left} total={run!.config.duration}>{clockText(left)}</Ring> : stage === 'collected' ? 'Done' : when(order.due, now)}</span>
      <b className="order-total">{money(order.total)}</b>
    </button></li>
  );
}
const FILTERS = [{ value: 'open', label: 'Open' }, { value: 'done', label: 'Finished' }, { value: 'all', label: 'All' }] as const;
export function Orders() {
  const { db, me, go } = useDesk();
  const now = useNow();
  const [filter, setFilter] = useState<'open' | 'done' | 'all'>('open');
  const [find, setFind] = useState('');
  const list = ordersFor(db, me).filter((o) => {
    const done = ['collected', 'cancelled'].includes(stageOf(o, now));
    return (filter === 'all' || (filter === 'done') === done) && `${o.id} ${o.label} ${nameOf(db, o.customer)} ${o.ink}`.toLowerCase().includes(find.trim().toLowerCase());
  });
  return (
    <>
      <header className="page-head" data-in><h1>Orders</h1>{me.role === 'customer' && <button type="button" className="primary" onClick={() => go('new')}>New order</button>}</header>
      <div className="tools" data-in><Segments label="Show" value={filter} options={FILTERS} onChange={setFilter} /><TextField label="Find by name, number or ink" value={find} onChange={setFind} /></div>
      {list.length ? <ul className="order-rows panel" role="list" data-in>{list.map((o) => <OrderRow key={o.id} order={o} />)}</ul> : <Empty icon="box" title={find ? 'Nothing matches' : 'Nothing here yet'} />}
    </>
  );
}

import type { ReactNode } from 'react';
import { HOURS, insight, sum, todays } from '../analytics/insight.ts';
import { dayOf, ordersFor, timeOf, when } from '../shop/access.ts';
import { money, productOf, STAGE_NAMES } from '../shop/catalog.ts';
import { alertsFor, pressPlan } from '../shop/plan.ts';
import { inkNow, stageOf } from '../shop/run.ts';
import { DAY, midnight } from '../shop/seed.ts';
import { advance, useNow } from '../shop/store.ts';
import { Bars, Figure, Heat, Outlook, Steps, Ticks } from '../ui/charts.tsx';
import { Empty, once, Swatch } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { InkField } from '../ui/InkField.tsx';
import { Photo } from '../ui/Product.tsx';
import { LatchBar } from './Ask.tsx';
import { useDesk } from './nav.tsx';
import { OrderRow } from './Orders.tsx';

const usd = (n: number) => money(n, false);
function AlertList() {
  const { db, me, go } = useDesk();
  const list = alertsFor(db, me, useNow()).slice(0, 6);
  return (
    <section className="panel alerts" data-in><h3>Needs you</h3>
      {list.length ? <ul role="list">{list.map((a) => <li key={a.id}><button type="button" data-hot={a.hot || undefined} onClick={() => (a.order ? go('order', a.order) : go('stock'))}><Icon name={a.hot ? 'alert' : 'clock'} /><span>{a.text}</span><Icon name="arrow" size={15} /></button></li>)}</ul>
        : <p className="muted">All clear.</p>}
    </section>
  );
}
const Tile = ({ name, value, note, children }: { readonly name: string; readonly value: string; readonly note: string; readonly children?: ReactNode }) => (
  <div className="tile" data-in><span>{name}</span><strong>{value}</strong><small>{note}</small>{children}</div>
);
export function Home() {
  const { me } = useDesk();
  return me.role === 'shop' ? <Dashboard /> : me.role === 'staff' ? <Floor /> : <Mine />;
}
function Mine() {
  const { db, me, go } = useDesk();
  const now = useNow();
  const mine = ordersFor(db, me);
  const open = mine.filter((o) => !['collected', 'cancelled'].includes(stageOf(o, now)));
  const hero = open.find((o) => stageOf(o, now) === 'live') ?? open[0];
  const spent = mine.filter((o) => stageOf(o, now) !== 'cancelled');
  const months = Array.from({ length: 14 }, (_, i) => midnight(now) - (13 - i) * DAY);
  return (
    <div className="grid">
      <section className="hero-card" data-in>
        <InkField ink={hero ? inkNow(hero, now) : 'Teal'} mode="flute" />
        <div className="hero-copy">
          <h1>{hero ? hero.label : `Hello, ${me.name.split(' ')[0]}`}</h1>
          <p>{hero ? `${STAGE_NAMES[stageOf(hero, now)]} · needed ${when(hero.due, now)}` : 'Nothing on the press yet.'}</p>
          <div className="row">{hero && <button type="button" className="glass" onClick={() => go('order', hero.id)}>Open order <Icon name="arrow" /></button>}<button type="button" className="glass" onClick={() => go('new')}><Icon name="plus" /> New order</button></div>
        </div>
        {hero && <Photo shape={hero.product} ink={inkNow(hero, now)} label={hero.label} image={db.designs.find((d) => d.id === hero.design)?.image} />}
      </section>
      <AlertList />
      <LatchBar />
      <Tile name="Open orders" value={String(open.length)} note={`${mine.length} placed in total`} />
      <Tile name="Spent here" value={usd(sum(spent.map((o) => o.total)))} note="Simulated payments"><Ticks label="Spending by day" values={months.map((d) => sum(spent.filter((o) => o.created >= d && o.created < d + DAY).map((o) => o.total)))} names={months.map(dayOf)} format={usd} /></Tile>
      <Tile name="Saved designs" value={String(db.designs.filter((d) => d.owner === me.id && !d.retired).length)} note="Ready to print again" />
      <section className="panel wide" data-in><header className="panel-head"><h3>Your orders</h3><button type="button" className="quiet" onClick={() => go('orders')}>See all</button></header>
        {mine.length ? <ul className="order-rows" role="list">{mine.slice(0, 5).map((o) => <OrderRow key={o.id} order={o} />)}</ul> : <Empty icon="box" title="No orders yet"><button type="button" className="primary" onClick={() => go('new')}>Make your first</button></Empty>}
      </section>
    </div>
  );
}
function Floor() {
  const { db, me, go } = useDesk();
  const now = useNow();
  const mine = ordersFor(db, me);
  const on = mine.find((o) => stageOf(o, now) === 'printing');
  const plan = pressPlan(db, me, now);
  const live = mine.filter((o) => stageOf(o, now) === 'live' && o.live?.config.provider === 'manual');
  const curve = insight(now).curve;
  return (
    <div className="grid">
      <section className="hero-card" data-in>
        <InkField ink={on ? inkNow(on, now) : 'Graphite'} mode="flute" />
        <div className="hero-copy"><h1>{on ? on.label : 'The press is free'}</h1><p>{on ? `${on.quantity} ${productOf(on.product).name.toLowerCase()} in ${inkNow(on, now)}, needed ${when(on.due, now)}` : 'Start the first job in the plan.'}</p>
          <div className="row">{on ? <><button type="button" className="glass" onClick={once(() => advance(on.id, 'printing'))}><Icon name="check" /> Printed and checked</button><button type="button" className="glass" onClick={() => go('order', on.id)}>Open</button></> : plan.smart.slots[0] && <button type="button" className="glass" onClick={once(() => advance(plan.smart.slots[0]!.id, 'queued'))}><Icon name="play" /> Start {plan.smart.slots[0].id}</button>}</div></div>
        {on && <Photo shape={on.product} ink={inkNow(on, now)} label={on.label} image={db.designs.find((d) => d.id === on.design)?.image} />}
      </section>
      <AlertList />
      <LatchBar />
      {live.length > 0 && <section className="panel wide" data-in><h3>Waiting for your word</h3><p className="muted">Customers sent these to you. Latch only acts on what you report.</p><ul className="order-rows" role="list">{live.map((o) => <OrderRow key={o.id} order={o} />)}</ul></section>}
      <Tile name="In your queue" value={String(plan.smart.slots.length)} note={`${Math.round(sum(plan.smart.slots.map((s) => s.minutes)))} press minutes`} />
      <Tile name="Washing saved" value={`${Math.max(0, plan.fifo.wash - plan.smart.wash)} min`} note="Against arrival order" />
      <Tile name="Finished today" value={String(mine.filter((o) => o.notes.some((n) => n.text === 'Printed and checked' && n.at >= midnight(now))).length)} note={timeOf(now)} />
      <section className="panel" data-in data-span="6"><header className="panel-head"><h3>Next up</h3><button type="button" className="quiet" onClick={() => go('plan')}>Full plan</button></header>
        <ol className="next" role="list">{plan.smart.slots.slice(0, 5).map((s) => <li key={s.id}><button type="button" onClick={() => go('order', s.id)}><Swatch ink={s.ink} /><b>{db.orders.find((o) => o.id === s.id)?.label}</b><span>{s.minutes} min{s.wash ? `, wash ${s.wash}` : ''}</span></button></li>)}</ol>
      </section>
      <div data-in data-span="6"><Figure title="How fast the press picks up" note={`Half start within ${curve.median} s. Demo history.`} head={['After', 'Started']} rows={[30, 60, 120, 180, 300].map((s) => ({ name: `${s} s`, cells: [`${Math.round((1 - (curve.points.findLast((p) => p.at <= s)?.waiting ?? 1)) * 100)}%`] }))}><Steps points={curve.points} max={420} /></Figure></div>
    </div>
  );
}
function Dashboard() {
  const { db, go } = useDesk();
  const now = useNow();
  const data = insight(now);
  const f = data.forecast!;
  const week = data.days.slice(-7);
  const last = sum(data.days.slice(-14, -7).map((d) => d.revenue));
  const total = sum(week.map((d) => d.revenue));
  const today = todays(db.orders, now);
  const open = db.orders.filter((o) => ['queued', 'printing', 'live'].includes(stageOf(o, now)));
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const hours = Array.from({ length: 24 }, (_, h) => db.orders.filter((o) => o.created >= midnight(now) && stageOf(o, now) !== 'cancelled' && new Date(o.created).getHours() === h).length);
  const change = Math.round((total / last - 1) * 100);
  return (
    <div className="grid">
      <div className="head-row" data-in><h1>Shop today</h1><p className="muted">Sales before today are demo history.</p></div>
      <Tile name="Last 7 days" value={usd(total)} note={`${change >= 0 ? 'Up' : 'Down'} ${Math.abs(change)}% on the week before`}><Ticks label="Revenue by day" values={data.days.slice(-28).map((d) => d.revenue)} names={data.days.slice(-28).map((d) => dayOf(d.at))} format={usd} /></Tile>
      <Tile name="Today so far" value={usd(today.revenue)} note={`${today.count} orders in this browser`}><Ticks label="Orders by hour today" values={hours} names={hours.map((_, h) => `${h}:00`)} format={(n) => `${n} orders`} /></Tile>
      <Tile name="Open jobs" value={String(open.length)} note={`${open.filter((o) => o.due - now < DAY).length} due within a day`}><div className="stages">{(['live', 'queued', 'printing'] as const).map((k) => { const n = open.filter((o) => stageOf(o, now) === k).length; return n ? <i key={k} data-stage={k} style={{ flexGrow: n }}>{n} {{ live: 'live', queued: 'waiting', printing: 'printing' }[k]}</i> : null; })}</div></Tile>
      <Tile name="On time" value={`${Math.round(data.onTime * 100)}%`} note="Last 30 days"><Ticks label="Late orders by day" values={data.days.slice(-28).map((d) => d.late)} names={data.days.slice(-28).map((d) => dayOf(d.at))} format={(n) => `${n} late`} /></Tile>
      <div data-in data-span="8"><Figure title="Revenue and the next 14 days" note={`${f.model}, tested on ${f.tested} days it had not seen. Misses by ${Math.round(f.error * 100)}% a day; last week’s figure misses by ${Math.round(f.naiveError * 100)}%.`}
        head={['Day', 'Revenue', 'Likely range']} legend={<><span><i className="key-bar" />Sold</span><span><i className="key-line" />Forecast</span><span><i className="key-band" />Likely range</span></>}
        rows={[...data.days.slice(-14).map((d) => ({ name: dayOf(d.at), cells: [usd(d.revenue), ''] })), ...f.next.map((d, i) => ({ name: dayOf(midnight(now) + i * DAY), cells: [usd(d.mean), `${usd(d.low)} to ${usd(d.high)}`] }))]}>
        <Outlook label="Revenue by day with forecast" format={usd} past={data.days.slice(-42).map((d) => ({ name: dayOf(d.at), value: d.revenue }))} next={f.next.map((d, i) => ({ name: dayOf(midnight(now) + i * DAY), ...d }))} /></Figure></div>
      <AlertList />
      <LatchBar />
      <div data-in data-span="6"><Figure title="What sells" note="Last 30 days. The notch is the month before." head={['Product', 'Revenue', 'Month before']} rows={data.mix.map((m) => ({ name: productOf(m.id).name, cells: [usd(m.revenue), usd(m.before)] }))}>
        <Bars format={usd} rows={data.mix.map((m) => ({ name: productOf(m.id).name, value: m.revenue, was: m.before, icon: <Icon name={m.id} /> }))} /></Figure></div>
      <div data-in data-span="6"><Figure title="When orders arrive" note="By weekday and hour, 120 days." head={['Day', ...HOURS.map((h) => `${h}:00`)]} rows={data.heat.map((r, i) => ({ name: days[i]!, cells: r.map(String) }))}><Heat grid={data.heat} rows={days} cols={HOURS.map((h) => `${h}:00`)} unit="orders" /></Figure></div>
      <section className="panel wide" data-in><header className="panel-head"><h3>Open jobs</h3><button type="button" className="quiet" onClick={() => go('orders')}>See all</button></header><ul className="order-rows" role="list">{open.slice(0, 6).map((o) => <OrderRow key={o.id} order={o} />)}</ul></section>
    </div>
  );
}

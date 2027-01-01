import { HOURS, insight, sum, todays } from '../analytics/insight.ts';
import { planEfficiency } from '../analytics/kpis.ts';
import { dayOf, ordersFor, when } from '../shop/access.ts';
import { money, productOf, STAGE_NAMES } from '../shop/catalog.ts';
import { alertsFor, armedLeft, gateOf, isDone, nextAuto, pressPlan } from '../shop/plan.ts';
import { inkNow, stageOf } from '../shop/run.ts';
import { DAY, midnight } from '../shop/seed.ts';
import { advance, arm, change, useNow } from '../shop/store.ts';
import { Bars, Figure, Heat, Kpi, Kpis, Outlook, Spark, Steps } from '../ui/charts.tsx';
import { Empty, once, Swatch } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { cue } from '../ui/Sound.tsx';
import { InkField } from '../ui/InkField.tsx';
import { Photo } from '../ui/Product.tsx';
import { LatchBar } from './Ask.tsx';
import { useDesk } from './nav.tsx';
import { Suite } from './Suite.tsx';
import { OrderRow } from './Orders.tsx';

const usd = (n: number) => money(n, false);
function AlertList() {
  const { db, me, go } = useDesk();
  const list = alertsFor(db, me, useNow()).slice(0, 5);
  return (
    <section className="panel alerts" data-in data-span="4"><h3>Needs you</h3>
      {list.length ? <ul role="list">{list.map((a) => <li key={a.id}><button type="button" data-hot={a.hot || undefined} onClick={() => (a.order ? go('order', a.order) : go('stock'))}><Icon name={a.hot ? 'alert' : 'clock'} /><span>{a.text}</span><Icon name="arrow" size={15} /></button></li>)}</ul>
        : <p className="muted">All clear.</p>}
    </section>
  );
}
/** Says which job Klərvoians will start next, and lets a person stop it first. */
export function NextStart() {
  const { db, me } = useDesk();
  const next = nextAuto(db, useNow());
  if (!next || me.role === 'customer') return null;
  return <div className="gate" data-in role="status"><Icon name="play" /><div><b>{next.by ?? 'Klərvoians'} starts {next.order.label} {next.inSeconds ? `in ${next.inSeconds} s` : 'now'}</b><small>No open question, enough material, and the press is free.</small></div><button type="button" onClick={() => change(next.order.id, { kind: 'pause', why: 'person' }, me.id)}>Hold it</button></div>;
}
export function Home() {
  const { me } = useDesk();
  return me.role === 'shop' ? <Dashboard /> : me.role === 'staff' ? <Floor /> : <Mine />;
}
const lastDays = (now: number, n: number) => Array.from({ length: n }, (_, i) => midnight(now) - (n - 1 - i) * DAY);
function Mine() {
  const { db, me, go } = useDesk();
  const now = useNow();
  const mine = ordersFor(db, me);
  const open = mine.filter((o) => !['collected', 'cancelled'].includes(stageOf(o, now)));
  const hero = open.find((o) => stageOf(o, now) === 'live') ?? open[0];
  const spent = mine.filter((o) => stageOf(o, now) !== 'cancelled');
  const days = lastDays(now, 14);
  const soon = open.filter((o) => stageOf(o, now) !== 'ready').sort((a, b) => a.due - b.due)[0];
  return (
    <div className="grid">
      <section className="hero-card" data-in data-span="8">
        <InkField />
        <div className="hero-copy pane">
          <h1>{hero ? hero.label : `Hello, ${me.name.split(' ')[0]}`}</h1>
          <p>{hero ? `${hero.hold ? 'Paused' : STAGE_NAMES[stageOf(hero, now)]}. Needed ${when(hero.due, now)}.` : 'Nothing is being printed for you right now.'}</p>
          <div className="row"><button type="button" className="primary" onClick={() => go('new')}><Icon name="plus" /> New order</button>{hero && <button type="button" onClick={() => go('order', hero.id)}>Open order</button>}</div>
        </div>
        {hero && <Photo shape={productOf(hero.product).shape} ink={inkNow(hero, now)} label={hero.label} image={db.designs.find((d) => d.id === hero.design)?.image} />}
      </section>
      <AlertList />
      <Kpis>
        <Kpi name="Open orders" value={String(open.length)} note={`${mine.length} placed in total`} />
        <Kpi name="Next one needed" value={soon ? when(soon.due, now).replace(/^in /, '') : 'None'} note={soon?.label ?? 'No open orders'} tone={soon && soon.due < now ? 'bad' : undefined} />
        <Kpi name="Spent here" value={usd(sum(spent.map((o) => o.total)))} note="Simulated payments"><Spark label="Spending by day" values={days.map((d) => sum(spent.filter((o) => o.created >= d && o.created < d + DAY).map((o) => o.total)))} names={days.map(dayOf)} format={usd} /></Kpi>
        <Kpi name="Ready to collect" value={String(mine.filter((o) => stageOf(o, now) === 'ready').length)} note="Waiting at the shop" />
      </Kpis>
      <LatchBar />
      <section className="panel" data-in><header className="panel-head"><h3>Your orders</h3><button type="button" className="quiet" onClick={() => go('orders')}>See all</button></header>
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
  const first = db.orders.find((o) => o.id === plan.smart.slots[0]?.id);
  const may = first && gateOf(db, first, now);
  const live = mine.filter((o) => stageOf(o, now) === 'live' && o.live?.config.provider === 'manual');
  const curve = insight(now).curve;
  const paused = mine.filter((o) => stageOf(o, now) === 'queued' && gateOf(db, o, now).verdict === 'pause').length;
  return (
    <div className="grid">
      <section className="hero-card" data-in data-span="8">
        <InkField />
        <div className="hero-copy pane"><h1>{on ? on.label : may?.verdict === 'wait' ? 'The press is busy' : 'The press is free'}</h1><p>{on ? `${on.quantity} ${productOf(on.product).name.toLowerCase()} in ${inkNow(on, now)}, needed ${when(on.due, now)}.` : may ? may.reason : 'Nothing is waiting to print.'}</p>
          <div className="row">{on ? <><button type="button" className="primary" onClick={once(() => { advance(on.id, 'printing', me.name); cue('done'); })}><Icon name="check" /> Printed and checked</button><button type="button" onClick={() => go('order', on.id)}>Open</button></> : first && <button type="button" className="primary" disabled={may?.verdict !== 'start' || armedLeft(first, now) !== undefined} onClick={once(() => { arm(first.id, me.name); })}><Icon name="play" /> Start {first.label}</button>}</div></div>
        {on && <Photo shape={productOf(on.product).shape} ink={inkNow(on, now)} label={on.label} image={db.designs.find((d) => d.id === on.design)?.image} />}
      </section>
      <AlertList />
      <NextStart />
      <Kpis>
        <Kpi name="Press efficiency" value={`${Math.round(planEfficiency(plan.smart) * 100)}%`} note={`${Math.round(planEfficiency(plan.fifo) * 100)}% in arrival order`} />
        <Kpi name="Ready to print" value={String(plan.smart.slots.length)} note={`${Math.round(sum(plan.smart.slots.map((s) => s.minutes)))} press minutes, ${paused} paused`} />
        <Kpi name="Washing saved" value={`${Math.max(0, plan.fifo.wash - plan.smart.wash)} min`} note="Against arrival order" />
        <Kpi name="Finished today" value={String(mine.filter((o) => o.notes.some((n) => isDone(n.text) && n.at >= midnight(now))).length)} note="Printed and checked here" />
      </Kpis>
      {live.length > 0 && <section className="panel" data-in><h3>Waiting for your word</h3><p className="muted">Customers sent these to you. Klərvoians only acts on what you report.</p><ul className="order-rows" role="list">{live.map((o) => <OrderRow key={o.id} order={o} />)}</ul></section>}
      <section className="panel" data-in data-span="6"><header className="panel-head"><h3>Next up</h3><button type="button" className="quiet" onClick={() => go('plan')}>Full plan</button></header>
        {plan.smart.slots.length ? <ol className="next" role="list">{plan.smart.slots.slice(0, 6).map((s) => <li key={s.id}><button type="button" onClick={() => go('order', s.id)}><Swatch ink={s.ink} /><b>{db.orders.find((o) => o.id === s.id)?.label}</b><span>{s.minutes} min{s.wash ? `, wash ${s.wash}` : ''}</span></button></li>)}</ol> : <p className="muted">Nothing is clear to print.</p>}
      </section>
      <div data-in data-span="6"><Figure title="How fast the press picks up" note={`Half start within ${curve.median} s. Demo history.`} head={['After', 'Started']} rows={[30, 60, 120, 180, 300].map((s) => ({ name: `${s} s`, cells: [`${Math.round((1 - (curve.points.findLast((p) => p.at <= s)?.waiting ?? 1)) * 100)}%`] }))}><Steps points={curve.points} max={420} /></Figure></div>
      <LatchBar />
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
  const moved = Math.round((total / last - 1) * 100);
  const month = data.days.slice(-28);
  const plan = pressPlan(db, { id: '', role: 'shop' }, now);
  return (
    <>
      <header className="page-head" data-in><div><h1>Shop today</h1><p className="muted">Sales before today are demo history.</p></div></header>
      <Suite now={now} />
      <Kpis>
        <Kpi name="Last 7 days" value={usd(total)} note={`${moved >= 0 ? 'Up' : 'Down'} ${Math.abs(moved)}% on the week before`}><Spark label="Revenue by day" values={month.map((d) => d.revenue)} names={month.map((d) => dayOf(d.at))} format={usd} /></Kpi>
        <Kpi name="Today so far" value={usd(today.revenue)} note={`${today.count} orders in this browser`}><Spark label="Orders by hour today" values={hours} names={hours.map((_, h) => `${h}:00`)} format={(n) => `${n} orders`} /></Kpi>
        <Kpi name="On time" value={`${Math.round(data.onTime * 100)}%`} note="Last 30 days"><Spark label="Late orders by day" values={month.map((d) => d.late)} names={month.map((d) => dayOf(d.at))} format={(n) => `${n} late`} /></Kpi>
        <Kpi name="Press efficiency" value={`${Math.round(planEfficiency(plan.smart) * 100)}%`} note={`${open.length} open jobs, ${open.filter((o) => o.due - now < DAY).length} due within a day`} />
      </Kpis>
      <div className="grid">
        <div data-in data-span="8"><Figure title="Revenue and the next 14 days" note={`${f.model}, tested on ${f.tested} days it had not seen. Misses by ${Math.round(f.error * 100)}% a day; last week’s figure misses by ${Math.round(f.naiveError * 100)}%.`}
          head={['Day', 'Revenue', 'Likely range']} legend={<><span><i />Sold</span><span><i data-b data-line />Forecast</span><span><i data-b data-band />Likely range</span></>}
          rows={[...data.days.slice(-14).map((d) => ({ name: dayOf(d.at), cells: [usd(d.revenue), ''] })), ...f.next.map((d, i) => ({ name: dayOf(midnight(now) + i * DAY), cells: [usd(d.mean), `${usd(d.low)} to ${usd(d.high)}`] }))]}>
          <Outlook label="Revenue by day with forecast" format={usd} past={data.days.slice(-42).map((d) => ({ name: dayOf(d.at), value: d.revenue }))} next={f.next.map((d, i) => ({ name: dayOf(midnight(now) + i * DAY), ...d }))} /></Figure></div>
        <AlertList />
        <LatchBar />
        <div data-in data-span="6"><Figure title="What sells" note="Last 30 days. The notch is the month before." head={['Product', 'Revenue', 'Month before']} rows={data.mix.map((m) => ({ name: productOf(m.id).name, cells: [usd(m.revenue), usd(m.before)] }))}>
          <Bars format={usd} rows={data.mix.map((m) => ({ name: productOf(m.id).name, value: m.revenue, was: m.before }))} /></Figure></div>
        <div data-in data-span="6"><Figure title="When orders arrive" note="By weekday and hour, 120 days." head={['Day', ...HOURS.map((h) => `${h}:00`)]} rows={data.heat.map((r, i) => ({ name: days[i]!, cells: r.map(String) }))}><Heat grid={data.heat} rows={days} cols={HOURS.map((h) => `${h}:00`)} unit="orders" /></Figure></div>
        <section className="panel" data-in><header className="panel-head"><h3>Open jobs</h3><button type="button" className="quiet" onClick={() => go('orders')}>See all</button></header><ul className="order-rows" role="list">{open.slice(0, 6).map((o) => <OrderRow key={o.id} order={o} />)}</ul></section>
      </div>
    </>
  );
}

import { useFilter } from '../ui/Filter.tsx';
import { useState } from 'react';
import { insight, sum } from '../analytics/insight.ts';
import { dayOf, timeOf, when } from '../shop/access.ts';
import { money } from '../shop/catalog.ts';
import { stockPlans } from '../shop/plan.ts';
import { buy, count, saveStock, settle, useNow } from '../shop/store.ts';
import { Bars, Figure, Kpi, Kpis, Level, Spark } from '../ui/charts.tsx';
import { NumberField, Select, TextField } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { Menu, Sheet, useToast, type MenuAt } from '../ui/Overlay.tsx';
import { useDesk } from './nav.tsx';

type Plan = ReturnType<typeof stockPlans>[number];
type Job = { readonly kind: 'order' | 'receive' | 'count' | 'edit'; readonly id: string };
const WORDS = { low: 'Reorder now', watch: 'Getting low', fine: 'Plenty' } as const;
const WHY = ['Counted the shelf', 'Damaged', 'Test prints', 'Returned to supplier'];
const TITLE = { order: 'Order more', receive: 'Receive a delivery', count: 'Correct the count', edit: 'Material' } as const;

/** One dialog for everything that changes a shelf. It closes only after the change is saved. */
function Change({ job, item, onClose }: { readonly job: Job; readonly item: Plan | undefined; readonly onClose: () => void }) {
  const { me } = useDesk();
  const say = useToast();
  const [n, setN] = useState(job.kind === 'order' ? item!.buy : job.kind === 'receive' ? item!.coming!.amount : item?.on ?? 0);
  const [why, setWhy] = useState(WHY[0]!);
  const [f, setF] = useState({ name: item?.name ?? '', unit: item?.unit ?? 'pieces', cost: String(item?.cost ?? ''), lead: String(item?.lead ?? 5), supplier: item?.supplier ?? '' });
  const [error, setError] = useState('');
  const field = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const run = (act: () => string) => { try { say(act()); onClose(); } catch (e) { setError(e instanceof Error ? e.message : 'That was not saved.'); } };
  const save = () => run(() => {
    if (job.kind === 'order') return `${buy(item!.id, n, me.name)} sent for ${n} ${item!.unit}`;
    if (job.kind === 'receive') { settle(item!.coming!.id, n); return `${n} ${item!.unit} added to ${item!.name.toLowerCase()}`; }
    if (job.kind === 'count') { count(item!.id, n, why); return `${item!.name} is now ${n}`; }
    saveStock({ id: item?.id, name: f.name, unit: f.unit, cost: Number(f.cost), lead: Number(f.lead), supplier: f.supplier });
    return item ? 'Material saved' : 'Material added. Count the shelf to set how many you have.';
  });
  return (
    <Sheet icon="layers" title={item && job.kind !== 'edit' ? `${TITLE[job.kind]}: ${item.name.toLowerCase()}` : item ? item.name : 'New material'} onClose={onClose}
      {...(job.kind === 'order' ? { note: `${item!.supplier || 'The supplier'} delivers in about ${item!.lead} days. Simulated, so nothing is bought.` } : {})}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); save(); }}>
        {job.kind === 'edit' ? <>
          <TextField label="Name" value={f.name} onChange={field('name')} max={32} autoFocus />
          <div className="pair"><TextField label="Counted in" value={f.unit} onChange={field('unit')} max={12} /><TextField label="Cost of one ($)" value={f.cost} onChange={field('cost')} max={8} mode="decimal" /></div>
          <div className="pair"><TextField label="Delivery days" value={f.lead} onChange={field('lead')} max={3} mode="decimal" /><TextField label="Supplier" value={f.supplier} onChange={field('supplier')} max={40} /></div></>
          : <NumberField label={job.kind === 'count' ? `${item!.unit} on the shelf` : `How many ${item!.unit}`} value={n} min={job.kind === 'count' ? 0 : 1} max={99_999} step={1} onChange={setN}
            {...(job.kind === 'order' ? { note: `${item!.buy} is the cheapest size to order, weighing delivery against storage` } : job.kind === 'receive' ? { note: `You ordered ${item!.coming!.amount}. Enter what really arrived.` } : {})} />}
        {job.kind === 'count' && <Select label="Why" value={why} options={WHY.map((w) => ({ value: w, label: w }))} onChange={setWhy} />}
        {(job.kind === 'order' || job.kind === 'receive') && <p className="muted">{job.kind === 'order' ? `Cost ${money(n * item!.cost)}.` : ''} You will have {item!.on + n} {item!.unit}.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row"><button className="primary big">{{ order: 'Send the order', receive: 'Add to stock', count: 'Save the count', edit: 'Save' }[job.kind]}</button>
          {job.kind === 'receive' && <button type="button" className="danger" onClick={() => run(() => { settle(item!.coming!.id, 0); return `${item!.coming!.id} cancelled`; })}>It is not coming</button>}</div>
      </form>
    </Sheet>
  );
}
export function Stock() {
  const { db, me } = useDesk();
  const now = useNow();
  const [job, setJob] = useState<Job | null>(null);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const data = insight(now);
  const rank = { low: 0, watch: 1, fine: 2 };
  const list = [...stockPlans(db, now)].sort((a, b) => rank[a.status] - rank[b.status] || a.daysLeft - b.daysLeft);
  const owner = me.role === 'shop';
  const { show, bar, matches } = useFilter(me.id, 'stock', [['all', 'All'], ['low', 'Running low']] as const);
  const rows = list.filter((s) => (show === 'all' || s.status !== 'fine') && matches(`${s.name} ${s.supplier ?? ''}`));
  const open = (db.purchases ?? []).filter((p) => p.state === 'sent');
  const days = data.days.slice(-30).map((d) => dayOf(d.at));
  const spend = data.days.slice(-30).map((_, i) => sum(list.map((s) => ((data.usage[s.id] ?? []).slice(-30)[i] ?? 0) * s.cost)));
  const known = list.filter((s) => Number.isFinite(s.daysLeft));
  const word = (s: Plan) => (s.coming ? { text: `${s.coming.amount} coming ${when(s.coming.eta, now)}`, icon: 'truck' as const } : { text: WORDS[s.status], icon: s.status === 'fine' ? 'check' as const : 'alert' as const });
  const low = list.filter((s) => s.status === 'low' && !s.coming).length;
  const actions = (s: Plan) => [
    ...(owner ? [s.coming ? { label: 'Receive a delivery', icon: 'truck' as const, run: () => setJob({ kind: 'receive', id: s.id }) } : { label: 'Order more', icon: 'plus' as const, run: () => setJob({ kind: 'order', id: s.id }) }] : []),
    { label: 'Correct the count', icon: 'check' as const, run: () => setJob({ kind: 'count', id: s.id }) },
    ...(owner ? [{ label: 'Edit material', icon: 'edit' as const, run: () => setJob({ kind: 'edit', id: s.id }) }] : []),
  ];
  return (
    <>
      <header className="page-head" data-in><h1>Stock</h1>{owner && <button type="button" onClick={() => setJob({ kind: 'edit', id: '' })}><Icon name="plus" /> Add material</button>}</header>
      <Kpis>
        <Kpi name="On the shelves" value={money(sum(list.map((m) => m.on * m.cost)), false)} note={`${list.length} materials`} />
        <Kpi name="To reorder" value={String(low)} note={low ? 'Below the safe level' : 'Every shelf is covered'} tone={low ? 'bad' : undefined} />
        <Kpi name="On the way" value={money(sum(open.map((p) => p.cost)), false)} note={`${open.length} open ${open.length === 1 ? 'order' : 'orders'}`} />
        <Kpi name="Used in 30 days" value={money(sum(spend), false)} note="Material cost, demo history"><Spark label="Material used by day" values={spend} names={days} format={(n) => money(n, false)} /></Kpi>
      </Kpis>
      <div className="grid">
        <section className="panel" data-in data-span="8"><h3>Materials</h3>
          {bar}
          {!rows.length && <p className="muted">Nothing matches.</p>}
          <table className="stock-table"><thead><tr><th scope="col">Material</th><th scope="col">On hand</th><th scope="col">Level</th><th scope="col">Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{rows.map((s) => { const full = Math.max(s.on, s.reorderAt * 2.6, 1); const w = word(s); const main = actions(s)[0]!; return (
              <tr key={s.id} onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, items: actions(s) }); }}>
                <th scope="row"><b>{s.name}</b><br /><small className="muted">{s.supplier || `${s.lead} day delivery`}</small></th><td><b>{s.on}</b> {s.unit}</td>
                <td className="wide-cell"><Level share={s.on / full} mark={s.reorderAt / full} /><small className="muted">{Number.isFinite(s.daysLeft) ? `${Math.floor(s.daysLeft)} days left, reorder at ${s.reorderAt}` : 'Not used yet'}</small></td>
                <td><span className="status" data-status={s.coming ? 'fine' : s.status}><Icon name={w.icon} size={15} />{w.text}</span></td>
                <td><div className="row"><button type="button" className={s.status === 'low' && !s.coming && owner ? 'primary' : ''} onClick={main.run}>{main.label === 'Receive a delivery' ? 'Receive' : main.label === 'Order more' ? 'Order' : 'Count'}</button>{owner && <button type="button" className="icon-button" aria-label={`More for ${s.name}`} onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); setMenu({ x: b.left, y: b.bottom + 4, items: actions(s) }); }}><Icon name="more" /></button>}</div></td>
              </tr>); })}</tbody></table>
        </section>
        <div data-in data-span="4"><Figure title="Days until empty" note="The notch is how long a delivery takes. A bar short of its notch runs out first." head={['Material', 'Days left', 'Delivery']} rows={known.map((s) => ({ name: s.name, cells: [String(Math.floor(s.daysLeft)), String(s.lead)] }))}>
          <Bars rows={known.map((s) => ({ name: s.name, value: Math.min(60, s.daysLeft), was: s.lead, b: s.daysLeft < s.lead }))} format={(n) => (n >= 60 ? '60+' : String(Math.floor(n)))} notch="days to deliver" /></Figure></div>
        <section className="panel" data-in data-span="6"><h3>Orders to suppliers</h3>{db.purchases?.length ? <div className="table-scroll" tabIndex={0} role="region" aria-label="Orders to suppliers"><table><tbody>{db.purchases.map((p) => <tr key={p.id}><th scope="row">{p.id}<br /><small>{dayOf(p.at)}</small></th><td>{p.amount} {db.stock.find((s) => s.id === p.stock)?.name.toLowerCase()}</td><td>{money(p.cost)}</td><td>{p.state === 'sent' ? `Due ${when(p.eta, now)}` : p.state === 'received' ? 'Received' : 'Cancelled'}</td></tr>)}</tbody></table></div> : <p className="muted">No orders yet. Klərvoians allows one open order per material, so nothing is bought twice.</p>}</section>
        <section className="panel" data-in data-span="6"><h3>Stock book</h3>{db.moves?.length ? <div className="table-scroll" tabIndex={0} role="region" aria-label="Stock book"><table><tbody>{db.moves.slice(0, 60).map((m, i) => <tr key={`${m.at}${i}`}><th scope="row">{dayOf(m.at)}, {timeOf(m.at)}</th><td>{db.stock.find((s) => s.id === m.stock)?.name}<br /><small className="muted">{m.why}</small></td><td>{m.change > 0 ? '+' : ''}{m.change}</td><td>{m.left} left</td></tr>)}</tbody></table></div> : <p className="muted">Every delivery, print and correction is written here.</p>}</section>
      </div>
      {menu && <Menu at={menu} onClose={() => setMenu(null)} />}
      {job && <Change key={job.kind + job.id} job={job} item={list.find((s) => s.id === job.id)} onClose={() => setJob(null)} />}
    </>
  );
}

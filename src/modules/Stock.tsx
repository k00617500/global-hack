import { useState } from 'react';
import { insight } from '../analytics/insight.ts';
import { dayOf } from '../shop/access.ts';
import { money } from '../shop/catalog.ts';
import { stockPlans } from '../shop/plan.ts';
import { restock, useNow } from '../shop/store.ts';
import { NumberField } from '../ui/fields.tsx';
import { Ticks } from '../ui/charts.tsx';
import { Icon } from '../ui/Icon.tsx';
import { Sheet, useToast } from '../ui/Overlay.tsx';
import { useDesk } from './nav.tsx';

const WORDS = { low: 'Reorder now', watch: 'Getting low', fine: 'Plenty' } as const;
export function Stock() {
  const { db, me } = useDesk();
  const now = useNow();
  const say = useToast();
  const [open, setOpen] = useState('');
  const [count, setCount] = useState(0);
  const data = insight(now);
  const rank = { low: 0, watch: 1, fine: 2 };
  const list = [...stockPlans(db, now)].sort((a, b) => rank[a.status] - rank[b.status] || a.daysLeft - b.daysLeft);
  const shown = list.find((s) => s.id === open);
  const value = list.reduce((s, m) => s + m.on * m.cost, 0);
  return (
    <>
      <header className="page-head" data-in><div><h1>Stock</h1><p className="muted">{money(value, false)} on the shelves, {list.filter((s) => s.status === 'low').length} to reorder</p></div></header>
      <ul className="stock" role="list">{list.map((s) => {
        const full = Math.max(s.on, s.reorderAt * 2.6);
        return (
          <li key={s.id} className="panel" data-in data-status={s.status}>
            <header><h3>{s.name}</h3><span><Icon name={s.status === 'fine' ? 'check' : 'alert'} size={15} />{WORDS[s.status]}</span></header>
            <strong>{s.on}<small>{s.unit}</small></strong>
            <div className="level" aria-hidden="true">{Array.from({ length: 48 }, (_, i) => <i key={i} data-on={i / 48 < s.on / full || undefined} data-line={Math.floor((s.reorderAt / full) * 48) === i || undefined} />)}</div>
            <p>{Number.isFinite(s.daysLeft) ? `About ${Math.floor(s.daysLeft)} days left. ` : ''}Delivery takes {s.lead}. Reorder at {s.reorderAt}.</p>
            <Ticks label={`${s.name} used each day`} values={(data.usage[s.id] ?? []).slice(-30)} names={data.days.slice(-30).map((d) => dayOf(d.at))} format={(n) => `${n} ${s.unit} used`} />
            {me.role === 'shop' && <button type="button" className={s.status === 'low' ? 'primary' : ''} onClick={() => { setOpen(s.id); setCount(s.buy); }}>Receive a delivery</button>}
          </li>);
      })}</ul>
      {shown && <Sheet title={shown.name} onClose={() => setOpen('')}><div className="stack">
        <NumberField label={`How many ${shown.unit} arrived`} value={count} min={1} max={9999} step={1} onChange={setCount} note={`${shown.buy} is the cheapest size to order, weighing delivery against storage`} />
        <p className="muted">Cost {money(count * shown.cost)}. You would have {shown.on + count} {shown.unit}.</p>
        <button type="button" className="primary big" onClick={() => { restock(shown.id, count); say(`${count} ${shown.unit} added to ${shown.name.toLowerCase()}`); setOpen(''); }}>Add to stock</button>
      </div></Sheet>}
    </>
  );
}

import { useState, type FormEvent } from 'react';
import { sum } from '../analytics/insight.ts';
import { INK_NAMES, itemId, money, onSale, productOf, quote } from '../shop/catalog.ts';
import { midnight } from '../shop/seed.ts';
import { sell, useNow } from '../shop/store.ts';
import { Bars, Figure, Kpi, Kpis, Spark } from '../ui/charts.tsx';
import { InkPicker, NumberField, Swatch, TextField } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { Photo } from '../ui/Product.tsx';
import { useToast } from '../ui/Overlay.tsx';
import { useDesk } from './nav.tsx';

interface Line { readonly product: string; readonly quantity: number; readonly ink: string }
const CASH = [20, 50, 100, 200, 500, 1000, 2000, 5000];
export function Till() {
  const { me, go, db } = useDesk();
  const now = useNow();
  const say = useToast();
  const [lines, setLines] = useState<readonly Line[]>([]);
  const [at, setAt] = useState(0);
  const [given, setGiven] = useState(0);
  const total = Math.round(sum(lines.map((l) => quote(productOf(l.product), l.quantity).total)) * 100) / 100;
  const line = lines[at];
  const edit = (change: Partial<Line>) => setLines(lines.map((l, i) => (i === at ? { ...l, ...change } : l)));
  const add = (product: string) => { setLines([...lines, { product, quantity: productOf(product).min, ink: 'Teal' }]); setAt(lines.length); };
  const [other, setOther] = useState('');
  const addOther = (e: FormEvent) => { e.preventDefault(); const id = itemId(other); if (id) { add(id); setOther(''); } };
  const pay = () => {
    let ids: readonly string[];
    // The basket stays as it was if the sale could not be saved.
    try { ids = sell(lines, me.name); } catch (e) { say(e instanceof Error ? e.message : 'That sale was not saved.', 'alert'); return; }
    say(`${ids.length === 1 ? `${ids[0]} is` : `${ids.length} jobs are`} in the queue${given > total ? `. Change: ${money(given - total)}` : ''}`, 'check', () => go('order', ids[0]!));
    setLines([]); setAt(0); setGiven(0);
  };
  const sold = db.orders.filter((o) => o.customer === 'walk-in' && o.created >= midnight(now) && o.stage !== 'cancelled');
  const takings = sum(sold.map((o) => o.total));
  const hours = Array.from({ length: 24 }, (_, h) => sum(sold.filter((o) => new Date(o.created).getHours() === h).map((o) => o.total)));
  const kinds = [...new Set(sold.map((o) => o.product))].map((id) => ({ name: productOf(id).name, value: sum(sold.filter((o) => o.product === id).map((o) => o.total)) })).sort((a, b) => b.value - a.value);
  return (
    <>
      <header className="page-head" data-in><h1>Till</h1></header>
      <Kpis>
        <Kpi name="Taken today" value={money(takings, false)} note="Simulated counter sales"><Spark label="Takings by hour" values={hours} names={hours.map((_, h) => `${h}:00`)} format={(n) => money(n, false)} /></Kpi>
        <Kpi name="Jobs sold" value={String(sold.length)} note="Since midnight" />
        <Kpi name="Typical sale" value={money(sold.length ? takings / sold.length : 0, false)} note="Per job" />
        <Kpi name="Pieces" value={String(sum(sold.map((o) => o.quantity)))} note={`${sold.filter((o) => o.stage === 'queued').length} jobs still waiting to print`} />
      </Kpis>
      <div className="till">
        <div className="stack">
          <div className="shelf">{onSale().map((p, i) => <button key={p.id} type="button" data-in onClick={() => add(p.id)}><Photo shape={p.shape} ink={INK_NAMES[i % INK_NAMES.length]!} label={p.name} /><b>{p.name}</b><small>{money(p.price)}, from {p.min}</small></button>)}</div>
          <form className="other-item" onSubmit={addOther} data-in><TextField label="Something else? Type any item" value={other} onChange={setOther} max={24} /><button type="submit" disabled={!itemId(other)}>Add to basket</button></form>
          {kinds.length > 0 && <div data-in><Figure title="Sold at the counter today" head={['Product', 'Taken']} rows={kinds.map((k) => ({ name: k.name, cells: [money(k.value)] }))}><Bars rows={kinds} format={(n) => money(n, false)} /></Figure></div>}
        </div>
        <section className="panel basket" data-in>
          <h2>Basket</h2>
          {lines.length ? <ul role="list">{lines.map((l, i) => <li key={i} data-on={i === at || undefined}><button type="button" onClick={() => setAt(i)}><Swatch ink={l.ink} /><span><b>{productOf(l.product).name}</b><small>{l.quantity} in {l.ink}</small></span><b>{money(quote(productOf(l.product), l.quantity).total)}</b></button><button type="button" className="icon-button" aria-label={`Remove ${productOf(l.product).name}`} onClick={() => { setLines(lines.filter((_, x) => x !== i)); setAt(Math.max(0, Math.min(at, lines.length - 2))); }}><Icon name="close" size={16} /></button></li>)}</ul> : <p className="muted">Tap a product to start a sale.</p>}
          {line && <div className="stack"><NumberField label="Quantity" value={line.quantity} min={productOf(line.product).min} max={2000} step={productOf(line.product).step} onChange={(quantity) => edit({ quantity })} /><InkPicker label="Ink" value={line.ink} inks={INK_NAMES} onChange={(ink) => edit({ ink })} /></div>}
          {lines.length > 0 && <><div className="cash"><span className="field-label">Cash given</span><div>{CASH.filter((c) => c >= total).slice(0, 3).map((c) => <button key={c} type="button" aria-pressed={given === c} onClick={() => setGiven(given === c ? 0 : c)}>{money(c, false)}</button>)}</div></div>
            <div className="total"><div><span>{given > total ? `Change ${money(given - total)}` : 'Total'}</span><strong>{money(total)}</strong></div><button type="button" className="primary big" onClick={pay}>Take payment</button></div><p className="muted small">Simulated sale. No money moves.</p></>}
        </section>
      </div>
    </>
  );
}

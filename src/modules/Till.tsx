import { useState } from 'react';
import { INK_NAMES, money, PRODUCTS, productOf, quote } from '../shop/catalog.ts';
import { sell } from '../shop/store.ts';
import type { Shape } from '../shop/types.ts';
import { InkPicker, NumberField, Swatch } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { Photo } from '../ui/Product.tsx';
import { useToast } from '../ui/Overlay.tsx';
import { useDesk } from './nav.tsx';

interface Line { readonly shape: Shape; readonly quantity: number; readonly ink: string }
const CASH = [20, 50, 100, 200, 500, 1000];
export function Till() {
  const { me, go } = useDesk();
  const say = useToast();
  const [lines, setLines] = useState<readonly Line[]>([]);
  const [at, setAt] = useState(0);
  const [given, setGiven] = useState(0);
  const total = Math.round(lines.reduce((s, l) => s + quote(productOf(l.shape), l.quantity).total, 0) * 100) / 100;
  const line = lines[at];
  const edit = (change: Partial<Line>) => setLines(lines.map((l, i) => (i === at ? { ...l, ...change } : l)));
  const add = (shape: Shape) => { setLines([...lines, { shape, quantity: productOf(shape).min, ink: 'Teal' }]); setAt(lines.length); };
  const pay = () => {
    let ids: readonly string[];
    // The basket stays as it was if the sale could not be saved.
    try { ids = sell(lines, me.name); } catch (e) { say(e instanceof Error ? e.message : 'That sale was not saved.', 'alert'); return; }
    say(`${ids.length === 1 ? `${ids[0]} is` : `${ids.length} jobs are`} in the queue${given > total ? `. Change: ${money(given - total)}` : ''}`, 'check', () => go('order', ids[0]!));
    setLines([]); setAt(0); setGiven(0);
  };
  return (
    <div className="till">
      <section className="till-shelf"><header className="page-head" data-in><h1>Till</h1></header><div className="shelf">{PRODUCTS.map((p, i) => <button key={p.id} type="button" data-in onClick={() => add(p.id)}><Photo shape={p.id} ink={INK_NAMES[i % INK_NAMES.length]!} label={p.name} /><b>{p.name}</b><small>{money(p.price)}, from {p.min}</small></button>)}</div></section>
      <section className="panel basket" data-in>
        <h2>Basket</h2>
        {lines.length ? <ul role="list">{lines.map((l, i) => <li key={i} data-on={i === at || undefined}><button type="button" onClick={() => setAt(i)}><Swatch ink={l.ink} /><span><b>{productOf(l.shape).name}</b><small>{l.quantity} in {l.ink}</small></span><b>{money(quote(productOf(l.shape), l.quantity).total)}</b></button><button type="button" className="icon-button" aria-label={`Remove ${productOf(l.shape).name}`} onClick={() => { setLines(lines.filter((_, x) => x !== i)); setAt(Math.max(0, Math.min(at, lines.length - 2))); }}><Icon name="close" size={16} /></button></li>)}</ul> : <p className="muted">Tap a product to start a sale.</p>}
        {line && <div className="stack"><NumberField label="Quantity" value={line.quantity} min={productOf(line.shape).min} max={2000} step={productOf(line.shape).step} onChange={(quantity) => edit({ quantity })} /><InkPicker label="Ink" value={line.ink} inks={INK_NAMES} onChange={(ink) => edit({ ink })} /></div>}
        {lines.length > 0 && <><div className="cash"><span className="field-label">Cash given</span><div>{CASH.filter((c) => c >= total).slice(0, 3).map((c) => <button key={c} type="button" aria-pressed={given === c} onClick={() => setGiven(given === c ? 0 : c)}>{money(c, false)}</button>)}</div></div>
          <div className="total"><div><span>{given > total ? `Change ${money(given - total)}` : 'Total'}</span><strong>{money(total)}</strong></div><button type="button" className="primary big" onClick={pay}>Take payment</button></div><p className="muted small">Simulated sale. No money moves.</p></>}
      </section>
    </div>
  );
}

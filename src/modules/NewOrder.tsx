import { useEffect, useRef, useState, type FormEvent } from 'react';
import { fit, INK_NAMES, money, onSale, productOf, quote, usual } from '../shop/catalog.ts';
import type { Press } from '../shop/run.ts';
import { placeOrder, twinOf } from '../shop/store.ts';
import { Bars, Figure, Kpi } from '../ui/charts.tsx';
import { iconOf, InkPicker, NumberField, Segments, Select, TextField, Toggle } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { InkField } from '../ui/InkField.tsx';
import { Viewer } from '../ui/Product.tsx';
import { UploadButton } from './Designs.tsx';
import { useDesk } from './nav.tsx';

const DUE = [{ value: '4', label: 'In 4 hours', note: 'Today' }, { value: '24', label: 'Tomorrow', note: '24 hours' }, { value: '72', label: 'In 3 days' }, { value: '168', label: 'Next week' }] as const;
const PRESS = [{ value: 'auto', label: 'Simulated press' }, { value: 'staff', label: 'A person at the press' }] as const;
type Draft = { product: string; quantity: number; chosen: boolean; ink: string; alt: string; label: string; design: string; due: (typeof DUE)[number]['value']; press: Press; cancel: boolean };
/** What was filled in before a trip to the studio, per person, for this visit. */
const kept = new Map<string, Draft>();
export function NewOrder() {
  const { db, me, place, go } = useDesk();
  const mine = db.designs.filter((d) => d.owner === me.id && !d.retired);
  const shelf = onSale();
  const [id, count] = (place.arg ?? '').split('*');
  const [f, setF] = useState<Draft>(() => {
    const before = kept.get(me.id);
    kept.delete(me.id);
    const design = mine.find((d) => d.id === place.arg)?.id;
    if (before && shelf.some((p) => p.id === before.product)) return { ...before, design: design ?? (mine.some((d) => d.id === before.design) ? before.design : 'house') };
    const p = shelf.find((x) => x.id === id) ?? shelf[0]!;
    return { product: p.id, quantity: fit(p, Number(count) || usual(p)), chosen: Boolean(count), ink: 'Coral', alt: 'Teal', label: '', design: design ?? 'house', due: '24', press: 'auto', cancel: true };
  });
  const set = (change: Partial<Draft>) => { setF((v) => ({ ...v, ...change })); setTwin(''); };
  const [error, setError] = useState('');
  const [twin, setTwin] = useState('');
  const warn = useRef<HTMLDivElement>(null);
  useEffect(() => { if (twin) warn.current?.focus(); }, [twin]);
  const product = productOf(f.product);
  const cost = quote(product, f.quantity);
  const image = mine.find((d) => d.id === f.design)?.image;
  const pick = (next: string) => { const p = productOf(next); set({ product: next, quantity: fit(p, f.chosen ? f.quantity : usual(p)) }); };
  const draft = f.design === 'house' ? undefined : f.design;
  const send = (sure: boolean) => {
    const order = { customer: me.id, product: f.product, quantity: f.quantity, ink: f.ink, ...(draft ? { design: draft } : {}) };
    const same = twinOf(db.orders, order, Date.now());
    if (same && !sure) { setTwin(same.id); return; }
    try {
      go('order', placeOrder({ ...order, allowTwin: sure, label: f.label.trim() || `${f.ink} ${product.name.toLowerCase()} run`, alt: f.alt, due: Date.now() + Number(f.due) * 3_600_000, press: f.press, cancel: f.cancel, review: me.prefs.pace === 'ask' }));
    } catch (x) { setError(x instanceof Error ? x.message : 'That order could not be sent.'); }
  };
  const studio = () => { kept.set(me.id, f); go('studio', `${draft ?? 'new'}~${f.product}~order`); };
  const sizes = [...new Set([product.min, 50, 100, 250, 500].map((n) => fit(product, n)))];
  const each = (n: number) => quote(product, n).total / n;
  return (
    <form className="maker" onSubmit={(e: FormEvent) => { e.preventDefault(); send(false); }}>
      <div className="maker-view" data-in>
        <InkField />
        <div className="maker-edit"><button type="button" onClick={studio}><Icon name="edit" /> {draft ? 'Edit artwork' : 'Design artwork'}</button></div>
        <Viewer shape={product.shape} ink={f.ink} label={f.label.trim() || product.name} image={image} />
        <fieldset className="shapes pane"><legend className="sr-only">Product</legend>{shelf.map((p) => <label key={p.id}><input type="radio" name="shape" checked={p.id === f.product} onChange={() => pick(p.id)} /><Icon name={iconOf(p.shape)} size={22} /><span>{p.name}</span></label>)}</fieldset>
      </div>
      <div className="maker-form" data-in>
        <h1>{product.name}</h1><p className="muted">{product.note}</p>
        <TextField label="Name this job" value={f.label} onChange={(label) => set({ label })} max={40} />
        <NumberField label="Quantity" value={f.quantity} min={product.min} max={2000} step={product.step} onChange={(quantity) => set({ quantity, chosen: true })} note={`From ${product.min}, in steps of ${product.step}`} />
        <InkPicker label="Ink" value={f.ink} inks={INK_NAMES} onChange={(ink) => set({ ink, ...(ink === f.alt ? { alt: f.ink } : {}) })} />
        <div className="pair">
          <Select label="Second choice" value={f.alt} options={INK_NAMES.filter((i) => i !== f.ink).map((i) => ({ value: i, label: i, ink: i }))} onChange={(alt) => set({ alt })} />
          <Select label="Needed" value={f.due} options={DUE} onChange={(due) => set({ due })} />
        </div>
        <div className="pair end"><Select label="Artwork" value={f.design} options={[{ value: 'house', label: 'House artwork', note: 'Drawn from the name' }, ...mine.map((d) => ({ value: d.id, label: d.name }))]} onChange={(design) => set({ design })} /><UploadButton onSaved={(design) => set({ design })} product={f.product} /></div>
        <details className="more"><summary>How it is handled</summary>
          <Segments label="Press" value={f.press} options={PRESS} onChange={(press) => set({ press })} />
          <p className="muted small">{f.press === 'staff' ? 'Open Latch in a second tab as Theo and answer as the press. Nothing happens until you report it.' : 'The demo shop answers by itself. Some replies come late or not at all.'}</p>
          <Toggle label="Latch may cancel" note="Needed to change ink once the shop has queued it." on={f.cancel} onChange={(cancel) => set({ cancel })} />
        </details>
        <div className="total"><div><span>{money(cost.unit)} each, {money(cost.setup)} setup{cost.off ? `, ${Math.round(cost.off * 100)}% off` : ''}</span><strong>{money(cost.total)}</strong></div><button className="primary big">Send to the shop <Icon name="arrow" /></button></div>
        {twin && <div className="gate" data-verdict="pause" ref={warn} tabIndex={-1} role="alert"><Icon name="alert" /><div><b>You already have this order</b><small>{twin} is the same product, amount, ink and artwork, and it is still open. Sending this prints it twice.</small>
          <div className="row"><button type="button" className="primary" onClick={() => go('order', twin)}>Open {twin}</button><button type="button" onClick={() => send(true)}>Print both</button></div></div></div>}
        {error && <p className="error" role="alert">{error}</p>}
        <p className="muted small">Simulated. Nothing is charged or printed.</p>
        <div className="pair"><Kpi name="Press time" value={`${cost.minutes} min`} note="For this run" /><Kpi name="Per piece" value={money(cost.total / f.quantity)} note="Setup included" /></div>
        <Figure title="Bigger runs cost less each" note="Price per piece with setup included. The notch is the run you picked." head={['Pieces', 'Each']} rows={sizes.map((n) => ({ name: String(n), cells: [money(each(n))] }))}><Bars rows={sizes.map((n) => ({ name: `${n} pieces`, value: each(n), was: cost.total / f.quantity }))} format={(n) => money(n)} notch="for your run" /></Figure>
      </div>
    </form>
  );
}

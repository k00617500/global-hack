import { useState, type FormEvent } from 'react';
import { fit, INK_NAMES, money, PRODUCTS, productOf, quote, usual } from '../shop/catalog.ts';
import type { Press } from '../shop/run.ts';
import { placeOrder } from '../shop/store.ts';
import type { Shape } from '../shop/types.ts';
import { InkPicker, NumberField, Segments, Select, TextField, Toggle } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { InkField } from '../ui/InkField.tsx';
import { Viewer } from '../ui/Product.tsx';
import { UploadButton } from './Designs.tsx';
import { useDesk } from './nav.tsx';

const DUE = [{ value: '4', label: 'In 4 hours', note: 'Today' }, { value: '24', label: 'Tomorrow', note: '24 hours' }, { value: '72', label: 'In 3 days' }, { value: '168', label: 'Next week' }] as const;
const PRESS = [{ value: 'auto', label: 'Simulated press' }, { value: 'staff', label: 'A person at the press' }] as const;
export function NewOrder() {
  const { db, me, place, go } = useDesk();
  const mine = db.designs.filter((d) => d.owner === me.id && !d.retired);
  const [id, count] = (place.arg ?? '').split('*');
  const asked = productOf(PRODUCTS.find((p) => p.id === id)?.id ?? 'poster');
  const [shape, setShape] = useState<Shape>(asked.id);
  const [quantity, setQuantity] = useState(() => fit(asked, Number(count) || usual(asked)));
  const [chosen, setChosen] = useState(Boolean(count));
  const [ink, setInk] = useState('Coral');
  const [alt, setAlt] = useState('Teal');
  const [label, setLabel] = useState('');
  const [design, setDesign] = useState(mine.find((d) => d.id === place.arg)?.id ?? 'house');
  const [due, setDue] = useState<(typeof DUE)[number]['value']>('24');
  const [press, setPress] = useState<Press>('auto');
  const [cancel, setCancel] = useState(true);
  const [error, setError] = useState('');
  const product = productOf(shape);
  const cost = quote(product, quantity);
  const pickShape = (s: Shape) => { const p = productOf(s); setShape(s); setQuantity(fit(p, chosen ? quantity : usual(p))); };
  const pickInk = (i: string) => { if (i === alt) setAlt(ink); setInk(i); };
  const send = (e: FormEvent) => {
    e.preventDefault();
    try {
      go('order', placeOrder({ customer: me.id, product: shape, label: label.trim() || `${ink} ${product.name.toLowerCase()} run`, quantity, ink, alt, due: Date.now() + Number(due) * 3_600_000, press, cancel, review: me.prefs.pace === 'ask', ...(design === 'house' ? {} : { design }) }));
    } catch (x) { setError(x instanceof Error ? x.message : 'That order could not be sent.'); }
  };
  return (
    <form className="maker" onSubmit={send}>
      <div className="maker-view" data-in>
        <InkField ink={ink} mode="soft" />
        <Viewer shape={shape} ink={ink} label={label.trim() || product.name} image={mine.find((d) => d.id === design)?.image} />
        <fieldset className="shapes"><legend className="sr-only">Product</legend>{PRODUCTS.map((p) => <label key={p.id}><input type="radio" name="shape" checked={p.id === shape} onChange={() => pickShape(p.id)} /><Icon name={p.id} size={24} /><span>{p.name}</span></label>)}</fieldset>
      </div>
      <div className="maker-form" data-in>
        <h1>{product.name}</h1><p className="muted">{product.note}</p>
        <TextField label="Name this job" value={label} onChange={setLabel} max={40} />
        <NumberField label="Quantity" value={quantity} min={product.min} max={2000} step={product.step} onChange={(n) => { setQuantity(n); setChosen(true); }} note={`From ${product.min}, in steps of ${product.step}`} />
        <InkPicker label="Ink" value={ink} inks={INK_NAMES} onChange={pickInk} />
        <div className="pair">
          <Select label="Second choice" value={alt} options={INK_NAMES.filter((i) => i !== ink).map((i) => ({ value: i, label: i, ink: i }))} onChange={setAlt} />
          <Select label="Needed" value={due} options={DUE} onChange={setDue} />
        </div>
        <div className="pair end"><Select label="Artwork" value={design} options={[{ value: 'house', label: 'House artwork', note: 'Drawn from the name' }, ...mine.map((d) => ({ value: d.id, label: d.name }))]} onChange={setDesign} /><UploadButton onSaved={setDesign} product={shape} /></div>
        <details className="more"><summary>How it is handled</summary>
          <Segments label="Press" value={press} options={PRESS} onChange={setPress} />
          <p className="muted small">{press === 'staff' ? 'Open Latch in a second tab as Theo and answer as the press. Nothing happens until you report it.' : 'The demo shop answers by itself. Some replies come late or not at all.'}</p>
          <Toggle label="Latch may cancel" note="Needed to change ink once the shop has queued it." on={cancel} onChange={setCancel} />
        </details>
        <div className="total"><div><span>{money(cost.unit)} each, {money(cost.setup)} setup{cost.off ? `, ${Math.round(cost.off * 100)}% off` : ''}</span><strong>{money(cost.total)}</strong></div><button className="primary big">Send to the shop <Icon name="arrow" /></button></div>
        {error && <p className="error" role="alert">{error}</p>}
        <p className="muted small">Simulated. Nothing is charged or printed.</p>
      </div>
    </form>
  );
}

import { useState, type FormEvent } from 'react';
import type { Fixture } from '../engine/operation.ts';
import { PRODUCTS, usual } from '../shop/catalog.ts';
import type { Custom } from '../shop/scenario.ts';
import { INK_NAMES } from '../shop/catalog.ts';
import { InkPicker, Select } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';

const REVISIONS = ['Make it hot pink please', 'Navy instead', 'Please cancel it', 'Keep the original', 'Can it look nicer?'];

/** A visitor's own case: the order, the late revision, and what the press does with it. */
export function Builder({ outcomes, onRun }: { readonly outcomes: readonly { readonly value: Fixture; readonly label: string; readonly note: string }[]; readonly onRun: (c: Custom) => void }) {
  const [product, setProduct] = useState('tee');
  const [ink, setInk] = useState('Teal');
  const [revision, setRevision] = useState(REVISIONS[0]!);
  const [at, setAt] = useState(18);
  const [press, setPress] = useState<Fixture>('queued');
  const chosen = PRODUCTS.find((p) => p.id === product) ?? PRODUCTS[0]!;
  const run = (e: FormEvent) => {
    e.preventDefault();
    if (revision.trim()) onRun({ product: `${chosen.name}s`, quantity: usual(chosen), ink, revision: revision.trim(), at, press });
  };
  return (
    <form className="builder" onSubmit={run}>
      <div className="builder-grid">
        <Select label="1. The order" value={product} options={PRODUCTS.map((p) => ({ value: p.id, label: p.name, note: `${usual(p)} pieces` }))} onChange={setProduct} />
        <InkPicker label="2. Its ink" value={ink} inks={INK_NAMES} onChange={setInk} />
        <label className="field"><span>3. The last-minute revision</span><input value={revision} maxLength={200} onChange={(e) => setRevision(e.target.value)} /></label>
        <label className="field"><span>4. Sent {at} seconds after the order</span><input type="range" min={5} max={100} value={at} onChange={(e) => setAt(Number(e.target.value))} /></label>
        <Select label="5. What the press does" value={press} options={outcomes} onChange={setPress} />
      </div>
      <div className="chips">{REVISIONS.map((r) => <button key={r} type="button" aria-pressed={r === revision} onClick={() => setRevision(r)}>{r}</button>)}</div>
      <button type="submit" className="primary" disabled={!revision.trim()}><Icon name="play" /> Run my scenario</button>
    </form>
  );
}

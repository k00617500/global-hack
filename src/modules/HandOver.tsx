import { useState } from 'react';
import { productOf } from '../shop/catalog.ts';
import { advance, countCheck } from '../shop/store.ts';
import type { Order } from '../shop/types.ts';
import { TextField } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { cue } from '../ui/Sound.tsx';
import { InvoiceAttachment } from './Invoice.tsx';
import { useDesk } from './nav.tsx';

/** The counter's three steps, in order: count the pieces, save the invoice, hand it over. */
export function HandOver({ order }: { readonly order: Order }) {
  const { me } = useDesk();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [saved, setSaved] = useState(false);
  const [wrong, setWrong] = useState('');
  const counted = order.counted === order.quantity;
  const thing = productOf(order.product).name.toLowerCase();
  const check = () => {
    const n = /^\d{1,6}$/.test(typed.trim()) ? Number(typed) : undefined;
    if (n === undefined) { setWrong('Enter the number of pieces you counted.'); return; }
    try { countCheck(order.id, n, me.name); } catch (e) { setWrong((e as Error).message); return; }
    const gap = order.quantity - n;
    cue(gap === 0 ? 'done' : 'alert');
    setWrong(gap === 0 ? '' : gap > 0 ? `${gap} short. Find or reprint them before handing over.` : `${-gap} too many. Take the extras out and count again.`);
  };
  return (
    <div className="hand-over" role="group" aria-label="Hand over">
      {!counted && !open && <button type="button" className="primary" onClick={() => setOpen(true)}><Icon name="check" /> Quantity check</button>}
      {!counted && open && (
        <form className="row" onSubmit={(e) => { e.preventDefault(); check(); }}>
          <p>Expected: <b>{order.quantity}</b> × {thing}</p>
          <TextField label="Actual count" value={typed} max={6} mode="decimal" onChange={setTyped} autoFocus />
          <button type="submit" className="primary">Confirm count</button>
        </form>
      )}
      {wrong && !counted && <p className="error" role="alert">{wrong}</p>}
      {counted && <p role="status"><Icon name="check" size={16} /> Count matches: {order.quantity} of {order.quantity}</p>}
      {counted && <div className="row">
        <InvoiceAttachment id={order.id} onSaved={() => setSaved(true)} />
        <button type="button" className="primary" disabled={!saved} onClick={() => { advance(order.id, 'ready', me.name); cue('done'); }}>Hand it over</button>
      </div>}
      {counted && !saved && <p className="muted small">Download the invoice to unlock the hand-over.</p>}
    </div>
  );
}

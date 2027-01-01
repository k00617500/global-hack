import { useState } from 'react';
import { resolution } from '../analytics/inks.ts';
import { productOf } from '../shop/catalog.ts';
import { saveDesign, swapDesign } from '../shop/store.ts';
import type { Order, Stage } from '../shop/types.ts';
import { Select } from '../ui/fields.tsx';
import { Sheet, useToast } from '../ui/Overlay.tsx';
import { PictureButton } from '../ui/Upload.tsx';
import { useDesk } from './nav.tsx';

/** The picture this job prints: what it is, whether it is sharp enough, and a way to send another while it waits. */
export function Artwork({ order, stage }: { readonly order: Order; readonly stage: Stage }) {
  const { db, me } = useDesk();
  const say = useToast();
  const [open, setOpen] = useState(false);
  const art = db.designs.find((d) => d.id === order.design);
  const waiting = stage === 'queued' && me.role !== 'staff';
  // Their own pictures, plus anything sent in this order's messages.
  const sent = new Set(db.messages.filter((m) => m.thread === order.id).map((m) => m.image));
  const choices = db.designs.filter((d) => d.id === order.design || (!d.retired && (d.owner === order.customer || sent.has(d.id))));
  if (!art && !waiting) return null;
  const product = productOf(order.product);
  const sharp = art && resolution(art.width, product.inches);
  const use = (id: string | undefined) => { if (!swapDesign(order.id, id)) say('The press may already have it, so the artwork stays.', 'alert'); };
  return (
    <section className="panel artwork" data-in>
      <h3>Artwork</h3>
      {art && sharp ? <>
        <button type="button" className="artwork-view" onClick={() => setOpen(true)}><img src={art.image} alt={art.name} /></button>
        <p className="muted small">{sharp.dpi} dpi, looks {sharp.verdict} on a {product.name.toLowerCase()}.</p>
        <div className="ink-bar" aria-label="Inks in this picture">{art.inks.map((i) => <i key={i.hex} style={{ flexGrow: i.share, background: i.hex }} title={`${i.hex}, ${Math.round(i.share * 100)}%`} />)}</div>
      </> : <p className="muted small">House artwork, drawn from the name.</p>}
      {waiting && <>
        {choices.length > 0 && <Select label="Print this" value={order.design ?? 'house'} options={[{ value: 'house', label: 'House artwork' }, ...choices.map((d) => ({ value: d.id, label: d.name }))]} onChange={(id) => use(id === 'house' ? undefined : id)} />}
        <PictureButton label="Add a picture" onPicture={(p) => { try { use(saveDesign({ ...p, owner: me.id })); } catch (e) { say(e instanceof Error ? e.message : 'That picture could not be saved.', 'alert'); } }} />
      </>}
      {open && art && <Sheet icon="image" title={art.name} onClose={() => setOpen(false)} wide><img className="artwork-full" src={art.image} alt={art.name} /><div><a className="button" href={art.image} download={`${art.name.replace(/[^\w -]/g, '').trim() || 'picture'}.${art.image.slice(11, art.image.indexOf(';')).replace('jpeg', 'jpg')}`}>Download</a></div></Sheet>}
    </section>
  );
}

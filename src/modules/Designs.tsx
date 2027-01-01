import { useRef, useState } from 'react';
import { resolution, separate } from '../analytics/inks.ts';
import { PRODUCTS, productOf } from '../shop/catalog.ts';
import { openWith, removeDesign, saveDesign, useNow } from '../shop/store.ts';
import type { Design, Shape } from '../shop/types.ts';
import { Empty, once, Segments } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { Sheet, useToast } from '../ui/Overlay.tsx';
import { Viewer } from '../ui/Product.tsx';
import { useDesk } from './nav.tsx';

const LIMIT = 12 * 1024 * 1024;
/** Redrawing the file drops its metadata, including where a photo was taken. */
async function prepare(file: File): Promise<Omit<Design, 'id' | 'at' | 'owner'>> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Choose a PNG, JPEG or WebP image.');
  if (file.size > LIMIT) throw new Error('That file is over 12 MB. Export a smaller one.');
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('That image could not be opened.'); });
  const k = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * k));
  canvas.height = Math.max(1, Math.round(bitmap.height * k));
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const { inks, coverage } = separate(c.getImageData(0, 0, canvas.width, canvas.height).data);
  const made = { name: file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Design', image: canvas.toDataURL('image/webp', 0.84), width: bitmap.width, height: bitmap.height, inks, coverage };
  bitmap.close();
  return made;
}
export function UploadButton({ onSaved, product, replace, label = 'Upload' }: { readonly onSaved?: (id: string) => void; readonly product?: Shape; readonly replace?: string; readonly label?: string }) {
  const { me } = useDesk();
  const say = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const take = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const made = await prepare(file);
      const id = saveDesign({ ...made, owner: me.id }, replace);
      const r = resolution(made.width, productOf(product ?? 'poster').inches);
      say(r.verdict === 'sharp' ? 'Design saved. It is sharp enough to print.' : `Design saved. At ${r.dpi} dpi it will look ${r.verdict} on a ${productOf(product ?? 'poster').name.toLowerCase()}.`, r.verdict === 'sharp' ? 'check' : 'alert');
      onSaved?.(id);
    } catch (e) { say(e instanceof Error ? e.message : 'That image could not be used.', 'alert'); } finally { setBusy(false); if (input.current) input.current.value = ''; }
  };
  return <><button type="button" disabled={busy} onClick={() => input.current?.click()}><Icon name="up" /> {busy ? 'Reading' : label}</button><input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => void take(e.target.files?.[0])} /></>;
}
function Check({ design, onClose, onSaved }: { readonly design: Design; readonly onClose: () => void; readonly onSaved: (id: string) => void }) {
  const { db, go } = useDesk();
  const now = useNow();
  const [sure, setSure] = useState(false);
  const using = openWith(db.orders, design.id, now).length;
  const [shape, setShape] = useState<Shape>('tee');
  const r = resolution(design.width, productOf(shape).inches);
  return (
    <Sheet title={design.name} onClose={onClose} wide>
      <div className="check"><Viewer shape={shape} ink="Graphite" label={design.name} image={design.image} />
        <div className="stack">
          <Segments label="Preview on" value={shape} options={PRODUCTS.slice(0, 4).map((p) => ({ value: p.id, label: p.name }))} onChange={setShape} />
          <div className="facts"><div><span>Resolution</span><b>{r.dpi} dpi</b><small>Looks {r.verdict} on a {productOf(shape).name.toLowerCase()}</small></div><div><span>Ink coverage</span><b>{Math.round(design.coverage * 100)}%</b><small>{design.coverage > 0.85 ? 'Heavy. Allow extra drying time' : 'Comfortable for any stock'}</small></div></div>
          <div><h3>Inks it needs</h3><div className="ink-bar">{design.inks.map((i) => <i key={i.hex} style={{ flexGrow: i.share, background: i.hex }} title={`${i.hex}, ${Math.round(i.share * 100)}%`} />)}</div>
            <ul className="ink-keys" role="list">{design.inks.map((i) => <li key={i.hex}><i style={{ background: i.hex }} />{i.hex}<b>{Math.round(i.share * 100)}%</b></li>)}</ul></div>
          <div className="row"><button type="button" className="primary" onClick={() => { onClose(); go('new', design.id); }}>Print it</button><UploadButton replace={design.id} label="Replace" product={shape} onSaved={onSaved} /><button type="button" onClick={once(() => { if (!sure) { setSure(true); return; } removeDesign(design.id); onClose(); })}><Icon name="trash" /> {sure ? 'Yes, delete it' : 'Delete'}</button></div>
          {sure && <p className="muted small" role="status">{using ? `${using} open order${using === 1 ? ' keeps' : 's keep'} this artwork until collected.` : 'This cannot be undone.'}</p>}
        </div></div>
    </Sheet>
  );
}
export function Designs() {
  const { db, me } = useDesk();
  const [open, setOpen] = useState('');
  const mine = db.designs.filter((d) => d.owner === me.id && !d.retired);
  const shown = mine.find((d) => d.id === open);
  return (
    <>
      <header className="page-head" data-in><h1>Designs</h1><UploadButton label="Upload a design" onSaved={setOpen} /></header>
      {mine.length ? <ul className="design-grid" role="list">{mine.map((d) => <li key={d.id} data-in><button type="button" onClick={() => setOpen(d.id)}><img src={d.image} alt="" /><b>{d.name}</b><small>{d.width} × {d.height}, {d.inks.length} inks</small></button></li>)}</ul>
        : <div data-in><Empty icon="art" title="Put your own artwork on anything"><p className="muted">Latch splits it into inks, checks the resolution and shows it on the product. The file stays in this browser.</p></Empty></div>}
      {shown && <Check key={shown.id} design={shown} onSaved={setOpen} onClose={() => setOpen('')} />}
    </>
  );
}

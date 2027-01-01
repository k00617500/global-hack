import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { resolution } from '../analytics/inks.ts';
import { onSale, productOf } from '../shop/catalog.ts';
import { openWith, removeDesign, renameDesign, saveDesign, useNow } from '../shop/store.ts';
import type { Design } from '../shop/types.ts';
import { ACCEPT, inspect, openImage } from '../studio/files.ts';
import { Bars, Figure, Kpi, Kpis } from '../ui/charts.tsx';
import { Empty, once, Select, TextField } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { InkField } from '../ui/InkField.tsx';
import { Menu, Sheet, useToast, type MenuAt } from '../ui/Overlay.tsx';
import { Viewer } from '../ui/Product.tsx';
import { useDesk } from './nav.tsx';

/** Browsers give a site about 5 MB for everything it saves. */
const ROOM = 5 * 1024 * 1024;
export function UploadButton({ onSaved, product = 'poster', replace, label = 'Upload' }: { readonly onSaved?: (id: string) => void; readonly product?: string; readonly replace?: string; readonly label?: string }) {
  const { me } = useDesk();
  const say = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const take = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const { canvas, ...made } = await openImage(file);
      const id = saveDesign({ ...made, ...inspect(canvas), owner: me.id }, replace);
      const p = productOf(product);
      const r = resolution(made.width, p.inches);
      say(r.verdict === 'sharp' ? 'Design saved. It is sharp enough to print.' : `Design saved. At ${r.dpi} dpi it will look ${r.verdict} on a ${p.name.toLowerCase()}.`, r.verdict === 'sharp' ? 'check' : 'alert');
      onSaved?.(id);
    } catch (e) { say(e instanceof Error ? e.message : 'That image could not be used.', 'alert'); } finally { setBusy(false); if (input.current) input.current.value = ''; }
  };
  return <><button type="button" disabled={busy} onClick={() => input.current?.click()}><Icon name="image" /> {busy ? 'Reading' : label}</button><input ref={input} type="file" accept={ACCEPT} hidden onChange={(e) => void take(e.target.files?.[0])} /></>;
}
function Check({ design, ask, onClose, onSaved }: { readonly design: Design; readonly ask: boolean; readonly onClose: () => void; readonly onSaved: (id: string) => void }) {
  const { db, go } = useDesk();
  const now = useNow();
  const [sure, setSure] = useState(ask);
  const using = openWith(db.orders, design.id, now).length;
  const [id, setId] = useState((onSale().find((p) => p.shape === 'tee') ?? onSale()[0]!).id);
  const [name, setName] = useState(design.name);
  const product = productOf(id);
  const r = resolution(design.width, product.inches);
  return (
    <Sheet title={design.name} onClose={onClose} wide>
      <div className="check"><div className="check-view"><InkField /><Viewer shape={product.shape} ink="Graphite" label={design.name} image={design.image} /></div>
        <div className="stack">
          <form className="pair end" onSubmit={(e) => { e.preventDefault(); if (name.trim() && name !== design.name) renameDesign(design.id, name); }}><TextField label="Name" value={name} max={40} onChange={setName} /><button disabled={!name.trim() || name === design.name}>Rename</button></form>
          <Select label="See it on" value={id} options={onSale().map((p) => ({ value: p.id, label: p.name }))} onChange={setId} />
          <div className="facts"><div><span>Resolution</span><b>{r.dpi} dpi</b><small>Looks {r.verdict} on a {product.name.toLowerCase()}</small></div><div><span>Ink coverage</span><b>{Math.round(design.coverage * 100)}%</b><small>{design.coverage > 0.85 ? 'Heavy. Allow extra drying time' : 'Comfortable for any stock'}</small></div></div>
          <div><h3>Inks it needs</h3><div className="ink-bar">{design.inks.map((i) => <i key={i.hex} style={{ flexGrow: i.share, background: i.hex }} title={`${i.hex}, ${Math.round(i.share * 100)}%`} />)}</div>
            <ul className="ink-keys" role="list">{design.inks.map((i) => <li key={i.hex}><i style={{ background: i.hex }} />{i.hex}<b>{Math.round(i.share * 100)}%</b></li>)}</ul></div>
          <div className="row"><button type="button" className="primary" onClick={() => { onClose(); go('new', design.id); }}>Print it</button><button type="button" onClick={() => { onClose(); go('studio', `${design.id}~${id}`); }}><Icon name="edit" /> Edit</button><UploadButton replace={design.id} label="Replace" product={id} onSaved={onSaved} /><button type="button" className="danger" onClick={once(() => { if (!sure) { setSure(true); return; } removeDesign(design.id); onClose(); })}><Icon name="trash" /> {sure ? 'Yes, delete it' : 'Delete'}</button></div>
          {sure && <p className="muted small" role="status">{using ? `${using} open order${using === 1 ? ' keeps' : 's keep'} this artwork until collected.` : 'This cannot be undone.'}</p>}
        </div></div>
    </Sheet>
  );
}
export function Designs() {
  const { db, me, place, go } = useDesk();
  const say = useToast();
  const [open, setOpen] = useState({ id: place.arg ?? '', ask: false });
  const [menu, setMenu] = useState<MenuAt | null>(null);
  useEffect(() => { if (place.arg) setOpen({ id: place.arg, ask: false }); }, [place.arg]);
  const mine = db.designs.filter((d) => d.owner === me.id && !d.retired);
  const shown = mine.find((d) => d.id === open.id);
  const show = (id: string) => setOpen({ id, ask: false });
  const used = mine.reduce((n, d) => n + d.image.length + (d.scene?.length ?? 0), 0);
  const poster = productOf('poster').inches;
  const sharp = mine.filter((d) => resolution(d.width, poster).verdict === 'sharp').length;
  const printed = mine.map((d) => ({ name: d.name, id: d.id, value: db.orders.filter((o) => o.design === d.id && o.stage !== 'cancelled').reduce((n, o) => n + o.quantity, 0) })).filter((d) => d.value).sort((a, b) => b.value - a.value).slice(0, 6);
  const copy = (d: Design) => { const { id: _, at: _at, retired: _r, ...rest } = d; try { saveDesign({ ...rest, name: `${d.name} copy`.slice(0, 40) }); say('Copied'); } catch (e) { say(e instanceof Error ? e.message : 'That was not saved.', 'alert'); } };
  const more = (d: Design, x: number, y: number) => setMenu({ x, y, items: [
    { label: 'Open', icon: 'eye', run: () => show(d.id) }, { label: 'Edit in the studio', icon: 'edit', run: () => go('studio', d.id) }, { label: 'Print it', icon: 'press', run: () => go('new', d.id) }, { label: 'Duplicate', icon: 'copy', run: () => copy(d) }, null,
    { label: 'Delete', icon: 'trash', danger: true, run: () => setOpen({ id: d.id, ask: true }) },
  ] });
  return (
    <>
      <header className="page-head" data-in><h1>Designs</h1><div className="row"><UploadButton label="Upload" onSaved={show} /><button type="button" className="primary" onClick={() => go('studio', 'new')}><Icon name="plus" /> New design</button></div></header>
      <Kpis>
        <Kpi name="Designs" value={String(mine.length)} note={`${mine.filter((d) => d.scene).length} made in the studio`} />
        <Kpi name="Sharp on a poster" value={mine.length ? `${Math.round((sharp / mine.length) * 100)}%` : 'None yet'} note={`${sharp} of ${mine.length} at print quality`} />
        <Kpi name="Pieces printed" value={String(printed.reduce((n, d) => n + d.value, 0))} note="From your own artwork" />
        <Kpi name="Space used" value={`${Math.round((used / ROOM) * 100)}%`} note={`${(used / 1024 / 1024).toFixed(1)} MB of about 5 MB in this browser`} tone={used > ROOM * 0.7 ? 'bad' : undefined} />
      </Kpis>
      {mine.length ? <ul className="design-grid" role="list">{mine.map((d) => <li key={d.id} data-in onContextMenu={(e: MouseEvent) => { e.preventDefault(); more(d, e.clientX, e.clientY); }}><button type="button" onClick={() => show(d.id)}><img src={d.image} alt="" /><b>{d.name}</b><small>{d.scene && d.width >= 12_000 ? 'Sharp at any size' : `${d.width} × ${d.height}`}, {d.inks.length} inks</small></button>
        <button type="button" className="icon-button corner" aria-label={`More for ${d.name}`} onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); more(d, b.left, b.bottom + 4); }}><Icon name="more" /></button></li>)}</ul>
        : <div data-in className="panel"><Empty icon="art" title="Put your own artwork on anything"><p className="muted">Upload a picture or start from a blank page. Your files stay in this browser.</p></Empty></div>}
      {printed.length > 0 && <div className="gap-top" data-in><Figure title="Pieces printed by design" head={['Design', 'Pieces']} rows={printed.map((d) => ({ name: d.name, cells: [String(d.value)] }))}><Bars rows={printed} format={String} /></Figure></div>}
      {menu && <Menu at={menu} onClose={() => setMenu(null)} />}
      {shown && <Check key={shown.id} design={shown} ask={open.ask} onSaved={show} onClose={() => { setOpen({ id: '', ask: false }); if (place.arg) go('designs'); }} />}
    </>
  );
}

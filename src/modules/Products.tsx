import { useFilter } from '../ui/Filter.tsx';
import { useState } from 'react';
import { insight, sum } from '../analytics/insight.ts';
import { margin } from '../analytics/kpis.ts';
import { INK_NAMES, money, products, quote, SHAPES, basicOf } from '../shop/catalog.ts';
import { stageOf } from '../shop/run.ts';
import { saveProduct, useNow } from '../shop/store.ts';
import type { Product, Shape } from '../shop/types.ts';
import { Bars, Figure, Kpi, Kpis } from '../ui/charts.tsx';
import { iconOf, Select, TextField, Toggle } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { InkField } from '../ui/InkField.tsx';
import { Menu, Sheet, useToast, type MenuAt } from '../ui/Overlay.tsx';
import { Photo, Viewer } from '../ui/Product.tsx';
import { useDesk } from './nav.tsx';

const NUMBERS = ['price', 'setup', 'min', 'step', 'pace', 'yield', 'inches'] as const;
type Form = Readonly<Record<(typeof NUMBERS)[number] | 'name' | 'note' | 'stock', string>> & { readonly shape: Shape; readonly hidden: boolean };
const formOf = (p: Omit<Product, 'id'>): Form => ({ name: p.name, note: p.note, stock: p.stock, shape: p.shape, hidden: !!p.hidden, ...Object.fromEntries(NUMBERS.map((k) => [k, String(p[k])])) as Record<(typeof NUMBERS)[number], string> });
const BLANK: Omit<Product, 'id'> = { ...basicOf('poster'), name: '', note: '' };

function Editor({ product, from, onClose }: { readonly product: Product | undefined; readonly from: Omit<Product, 'id'>; readonly onClose: () => void }) {
  const { db } = useDesk();
  const say = useToast();
  const [f, setF] = useState<Form>(() => formOf(from));
  const [error, setError] = useState('');
  const set = (next: Partial<Form>) => { setF((v) => ({ ...v, ...next })); setError(''); };
  const field = (k: keyof Form, label: string, max = 8) => <TextField label={label} value={String(f[k])} max={max} {...((NUMBERS as readonly string[]).includes(k) ? { mode: 'decimal' as const } : {})} onChange={(v) => set({ [k]: v })} />;
  const draft = { name: f.name, note: f.note, stock: f.stock, shape: f.shape, ...(f.hidden ? { hidden: true } : {}), ...Object.fromEntries(NUMBERS.map((k) => [k, Number(f[k])])) as Record<(typeof NUMBERS)[number], number> };
  const sizes = [draft.min, 50, 100, 250].filter((n, i, a) => n > 0 && a.indexOf(n) === i);
  const item = db.stock.find((s) => s.id === f.stock);
  const save = () => { try { saveProduct({ ...draft, id: product?.id }); say(product ? `${draft.name.trim()} updated` : `${draft.name.trim()} is on sale`); onClose(); } catch (e) { setError(e instanceof Error ? e.message : 'That was not saved.'); } };
  return (
    <Sheet icon="layers" title={product ? product.name : 'New product'} onClose={onClose} wide note="Orders already placed keep the price they were made at.">
      <form className="check" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="stack"><div className="check-view"><InkField /><Viewer shape={f.shape} ink="Teal" label={f.name || 'New product'} image={undefined} /></div>
          <Figure title="What a customer pays" note={item ? `About ${Math.round(margin(draft.price, item.cost, draft.yield || 1) * 100)}% is left after material.` : 'Choose a material.'} head={['Pieces', 'Total', 'Each']} rows={sizes.map((n) => ({ name: String(n), cells: [money(quote({ ...draft, id: '' }, n).total), money(quote({ ...draft, id: '' }, n).total / n)] }))}>
            <Bars rows={sizes.map((n) => ({ name: `${n} pieces`, value: quote({ ...draft, id: '' }, n).total || 0 }))} format={(n) => money(n)} /></Figure></div>
        <div className="stack">
          {field('name', 'Name', 24)}{field('note', 'Short description', 60)}
          <div className="pair"><Select label="Shape" value={f.shape} options={SHAPES.map((s) => ({ value: s, label: basicOf(s).name, icon: iconOf(s) }))} onChange={(shape) => set({ shape })} /><Select label="Material" value={f.stock} options={db.stock.map((s) => ({ value: s.id, label: s.name }))} onChange={(stock) => set({ stock })} /></div>
          <div className="pair">{field('price', 'Price each ($)')}{field('setup', 'Setup per run ($)')}</div>
          <div className="pair">{field('min', 'Smallest order')}{field('step', 'Sold in steps of')}</div>
          <div className="pair">{field('pace', 'Press minutes per 100')}{field('yield', 'Pieces per unit of material')}</div>
          {field('inches', 'Print width (inches)')}
          <Toggle label="On sale" note="Turn this off to take it out of the shop. Old orders still show it." on={!f.hidden} onChange={(on) => set({ hidden: !on })} />
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row"><button className="primary big">{product ? 'Save changes' : 'Add to the shop'}</button><button type="button" className="big" onClick={onClose}>Cancel</button></div>
        </div>
      </form>
    </Sheet>
  );
}
export function Products() {
  const { db } = useDesk();
  const say = useToast();
  const now = useNow();
  const [open, setOpen] = useState<{ readonly product?: Product; readonly from: Omit<Product, 'id'> } | null>(null);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const list = products();
  const sale = list.filter((p) => !p.hidden);
  const { me } = useDesk();
  const { show, bar, matches } = useFilter(me.id, 'products', [['all', 'All'], ['sale', 'On sale'], ['hidden', 'Hidden']] as const);
  const cards = list.filter((p) => (show === 'all' || (show === 'hidden') === !!p.hidden) && matches(`${p.name} ${p.note}`));
  const mix = insight(now).mix;
  const sold = (p: Product) => (mix.find((m) => m.id === p.id)?.revenue ?? 0) + sum(db.orders.filter((o) => o.product === p.id && stageOf(o, now) !== 'cancelled').map((o) => o.total));
  const left = (p: Product) => margin(p.price, db.stock.find((s) => s.id === p.stock)?.cost ?? 0, p.yield);
  const rows = [...list].map((p) => ({ name: p.name, value: sold(p) })).sort((a, b) => b.value - a.value);
  const keep = [...sale].map((p) => ({ name: p.name, value: Math.max(0, left(p) * 100) })).sort((a, b) => b.value - a.value);
  const flip = (p: Product) => { const { hidden, ...rest } = p; try { saveProduct(hidden ? rest : { ...rest, hidden: true }); say(hidden ? `${p.name} is back on sale` : `${p.name} is off the shelf`); } catch (e) { say(e instanceof Error ? e.message : 'That was not saved.', 'alert'); } };
  const actions = (p: Product) => [
    { label: 'Edit', icon: 'edit' as const, run: () => setOpen({ product: p, from: p }) }, { label: 'Duplicate', icon: 'copy' as const, run: () => setOpen({ from: { ...p, name: `${p.name} copy`.slice(0, 24) } }) },
    { label: p.hidden ? 'Put back on sale' : 'Take off sale', icon: p.hidden ? 'eye' as const : 'eyeOff' as const, run: () => flip(p) },
  ];
  return (
    <>
      <header className="page-head" data-in><h1>Products</h1><button type="button" className="primary" onClick={() => setOpen({ from: BLANK })}><Icon name="plus" /> Add product</button></header>
      <Kpis>
        <Kpi name="On sale" value={String(sale.length)} note={list.length > sale.length ? `${list.length - sale.length} hidden` : 'Everything is visible'} />
        <Kpi name="Best seller" value={rows[0]?.name ?? 'None'} note={`${money(rows[0]?.value ?? 0, false)} in 30 days, demo history included`} />
        <Kpi name="Left after material" value={`${Math.round((sum(sale.map(left)) / Math.max(1, sale.length)) * 100)}%`} note="Average share of the price" />
        <Kpi name="Thinnest margin" value={keep.at(-1)?.name ?? 'None'} note={`${Math.round(keep.at(-1)?.value ?? 0)}% left after material`} />
      </Kpis>
      {bar}
      {!cards.length && <p className="muted">Nothing matches.</p>}
      <div className="cards">{cards.map((p, i) => { const s = db.stock.find((x) => x.id === p.stock); return (
        <article key={p.id} className="card" data-off={p.hidden || undefined} data-in onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, items: actions(p) }); }}>
          <Photo shape={p.shape} ink={INK_NAMES[i % INK_NAMES.length]!} label={p.name} />
          <div><b>{p.name}</b><small>{p.note || 'No description'}</small></div>
          <p>{money(p.price)} <small>each, from {p.min}</small><br /><small>{p.hidden ? 'Hidden from customers' : s ? `${s.on * p.yield} can be made from stock` : 'No material'}</small></p>
          <div className="row"><button type="button" onClick={() => setOpen({ product: p, from: p })}>Edit</button><button type="button" className="icon-button" aria-label={`More for ${p.name}`} onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); setMenu({ x: b.left, y: b.bottom + 4, items: actions(p) }); }}><Icon name="more" /></button></div>
        </article>); })}</div>
      <div className="grid gap-top">
        <div data-in data-span="6"><Figure title="Sales by product" note="Last 30 days of demo history plus orders in this browser." head={['Product', 'Sales']} rows={rows.map((r) => ({ name: r.name, cells: [money(r.value, false)] }))}><Bars rows={rows} format={(n) => money(n, false)} /></Figure></div>
        <div data-in data-span="6"><Figure title="Left after material" note="Share of the price for one piece, before press time." head={['Product', 'Left']} rows={keep.map((r) => ({ name: r.name, cells: [`${Math.round(r.value)}%`] }))}><Bars rows={keep} format={(n) => `${Math.round(n)}%`} /></Figure></div>
      </div>
      {menu && <Menu at={menu} onClose={() => setMenu(null)} />}
      {open && <Editor key={open.product?.id ?? open.from.name} product={open.product} from={open.from} onClose={() => setOpen(null)} />}
    </>
  );
}

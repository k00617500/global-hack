import { useEffect, useMemo, useRef, useState } from 'react';
import type { View } from '../shop/assist.ts';
import { nameOf, ordersFor } from '../shop/access.ts';
import { onSale } from '../shop/catalog.ts';
import type { IconName } from '../ui/Icon.tsx';
import { Icon } from '../ui/Icon.tsx';
import { Sheet } from '../ui/Overlay.tsx';
import { modulesFor, TITLES, useDesk } from './nav.tsx';

interface Hit { readonly id: string; readonly title: string; readonly note: string; readonly icon: IconName; readonly view: View; readonly arg?: string }
/** Pages, orders and products in one list. Anything else becomes a question for Klərvoians. */
export function Search({ onClose }: { readonly onClose: () => void }) {
  const { db, me, go } = useDesk();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  const all = useMemo<readonly Hit[]>(() => [
    ...[...modulesFor(me), 'settings' as const].map((v) => ({ id: `p${v}`, title: TITLES[v][0], note: 'Page', icon: TITLES[v][1], view: v })),
    ...ordersFor(db, me).map((o) => ({ id: o.id, title: o.label, note: `${o.id}, ${nameOf(db, o.customer)}`, icon: 'box' as const, view: 'order' as const, arg: o.id })),
    ...(me.role === 'customer' ? onSale().map((p) => ({ id: `s${p.id}`, title: p.name, note: 'Order this product', icon: 'products' as const, view: 'new' as const, arg: p.id })) : []),
  ], [db, me]);
  const words = q.trim().toLowerCase();
  const hits = [...all.filter((h) => !words || `${h.title} ${h.note}`.toLowerCase().includes(words)).slice(0, 8), ...(words ? [{ id: 'ask', title: `Ask Klərvoians: ${q.trim()}`, note: 'Answered from your records', icon: 'spark' as const, view: 'latch' as const, arg: q.trim() }] : [])];
  const open = (h: Hit | undefined) => { if (!h) return; onClose(); go(h.view, h.arg); };
  const chosen = Math.min(at, hits.length - 1);
  return (
    <Sheet icon="search" title="Search" onClose={onClose}>
      <form className="search" onSubmit={(e) => { e.preventDefault(); open(hits[chosen]); }}>
        <label className="search-box"><Icon name="search" /><input ref={box} aria-label="Search pages, orders and products" placeholder="Pages, orders, products, or a question" value={q} maxLength={200} role="combobox" aria-expanded="true" aria-controls="search-hits" aria-activedescendant={hits[chosen] ? `hit-${hits[chosen]!.id}` : undefined}
          onChange={(e) => { setQ(e.target.value); setAt(0); }} onKeyDown={(e) => { const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (by) { e.preventDefault(); setAt((chosen + by + hits.length) % hits.length); } }} /></label>
        <ul id="search-hits" role="listbox" aria-label="Results">{hits.map((h, i) => <li key={h.id} id={`hit-${h.id}`} role="option" aria-selected={i === chosen} onPointerEnter={() => setAt(i)} onClick={() => open(h)}><Icon name={h.icon} /><span><b>{h.title}</b><small>{h.note}</small></span></li>)}</ul>
      </form>
    </Sheet>
  );
}

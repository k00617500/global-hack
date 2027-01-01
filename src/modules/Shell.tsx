import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { alertsFor } from '../shop/plan.ts';
import type { View } from '../shop/assist.ts';
import { resetShop, updatePerson, useDb, useNow, useTrouble } from '../shop/store.ts';
import type { Person } from '../shop/types.ts';
import { inkFill, Toggle } from '../ui/fields.tsx';
import { INK_NAMES } from '../shop/catalog.ts';
import { Icon } from '../ui/Icon.tsx';
import { Brand, Mark } from '../ui/Mark.tsx';
import { useEnter } from '../ui/motion.ts';
import { Sheet, useToast } from '../ui/Overlay.tsx';
import { ThemeButton } from '../ui/Theme.tsx';
import { Ask } from './Ask.tsx';
import { Designs } from './Designs.tsx';
import { Home } from './Home.tsx';
import { Messages } from './Messages.tsx';
import { canOpen, DeskContext, modulesFor, TITLES, useDesk, type Place } from './nav.tsx';
import { NewOrder } from './NewOrder.tsx';
import { OrderPage } from './OrderPage.tsx';
import { Orders } from './Orders.tsx';
import { Plan } from './Plan.tsx';
import { Stock } from './Stock.tsx';
import { Till } from './Till.tsx';

const PAGES = { home: Home, new: NewOrder, orders: Orders, order: OrderPage, designs: Designs, messages: Messages, till: Till, stock: Stock, plan: Plan, latch: Ask } satisfies Record<View, () => React.ReactNode>;
export const Face = ({ person, size = 30 }: { readonly person: Pick<Person, 'name' | 'tint'>; readonly size?: number }) => (
  <span className="face" style={{ ...inkFill(INK_NAMES[person.tint % INK_NAMES.length]!), width: size, height: size, fontSize: size * 0.4 }} aria-hidden="true">{person.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>
);

/** Turns what changed into a short notice, once per change. */
function Watcher() {
  const now = useNow();
  const say = useToast();
  const { me, go, db } = useDesk();
  const known = useRef<ReadonlySet<string> | null>(null);
  const list = alertsFor(db, me, now);
  const key = list.filter((a) => a.hot).map((a) => a.id).join();
  useEffect(() => {
    const hot = list.filter((a) => a.hot);
    const before = known.current;
    known.current = new Set(hot.map((a) => a.id));
    // The first look only learns what is already going on.
    if (before) for (const a of hot) if (!before.has(a.id)) say(a.text, 'alert', () => (a.order ? go('order', a.order) : go('stock')));
  }, [key]);
  return null;
}
export function Shell({ me, place, onGo, onLeave, framed = false }: {
  readonly me: Person; readonly place: Place; readonly onGo: (view: View, arg?: string) => void; readonly onLeave: () => void; readonly framed?: boolean;
}) {
  const db = useDb();
  const trouble = useTrouble();
  const [settings, setSettings] = useState(false);
  const main = useRef<HTMLDivElement>(null);
  const view = canOpen(me, place.view) ? place.view : 'home';
  const go = useRef(onGo);
  go.current = onGo;
  const desk = useMemo(() => ({ me, db, place: { view, arg: place.arg }, go: (v: View, arg?: string) => go.current(v, arg), leave: onLeave, framed }), [me, db, view, place.arg, onLeave, framed]);
  // A question in the address is not another page, so the conversation must not restart for it.
  const pageKey = `${view}/${view === 'latch' ? '' : place.arg ?? ''}/${me.id}`;
  const enter = useEnter<HTMLDivElement>(pageKey);
  const modules = modulesFor(me);
  const lit = view === 'order' ? 'orders' : view;
  const Page = PAGES[view];
  const shown = useRef('');
  useEffect(() => {
    const key = `${view}/${place.arg}`;
    if (shown.current && shown.current !== key) { main.current?.scrollTo(0, 0); main.current?.focus({ preventScroll: true }); setSettings(false); }
    shown.current = key;
  }, [view, place.arg]);
  useEffect(() => {
    if (framed) return;
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); go.current('latch'); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [framed]);
  const at = modules.indexOf(lit);
  return (
    <DeskContext value={desk}>
      <Watcher />
      <div className="shell" data-framed={framed || undefined} data-role={me.role}>
        <aside className="rail">
          <Brand href={framed ? '#demo' : '#app/home'} />
          <nav aria-label="Sections" style={{ '--at': at, '--n': modules.length } as CSSProperties} data-none={at < 0 || undefined}>
            <span className="rail-thumb" aria-hidden="true" />
            {modules.map((v) => <button key={v} type="button" aria-current={v === lit ? 'page' : undefined} onClick={() => onGo(v)}><Icon name={TITLES[v][1]} /><span>{TITLES[v][0]}</span></button>)}
          </nav>
          <button type="button" className="rail-latch" aria-current={view === 'latch' ? 'page' : undefined} onClick={() => onGo('latch')}><Mark size={22} /><span>Ask Latch{!framed && <small>Ctrl K</small>}</span></button>
          <button type="button" className="rail-me" onClick={() => setSettings(true)}><Face person={me} /><span><b>{me.name}</b><small>{{ customer: 'Customer', shop: 'Shop owner', staff: 'Press operator' }[me.role]}</small></span></button>
        </aside>
        <div className="stage" ref={main} id={framed ? undefined : 'main'} tabIndex={-1} role={framed ? 'region' : 'main'} aria-label={TITLES[view][0]}>
          {trouble && <p className="trouble" role="alert"><Icon name="alert" /> {trouble}</p>}
          <div className="page" data-view={view} ref={enter} key={pageKey}><Page /></div>
        </div>
      </div>
      {settings && <Sheet title={me.name} onClose={() => setSettings(false)}>
        <div className="stack">
          <Toggle label="Let Latch use Mistral" note="Sends your question, order facts and job titles to Mistral, not people’s names. Off means answers come from this device only." on={me.prefs.ai} onChange={(ai) => updatePerson(me.id, { ai })} />
          <Toggle label="Ask before a replacement" note="New orders wait for your yes before Latch sends a second one." on={me.prefs.pace === 'ask'} onChange={(v) => updatePerson(me.id, { pace: v ? 'ask' : 'act' })} />
          <div className="row"><ThemeButton words />{me.demo && <button type="button" onClick={() => { resetShop(); setSettings(false); onGo('home'); }}><Icon name="reset" /> Reset the demo shop</button>}
            <button type="button" onClick={onLeave}><Icon name="out" /> {framed ? 'Leave the demo' : 'Sign out'}</button></div>
          <p className="muted small">People, orders and designs stay in this browser. The PIN tells people apart on a shared screen; it does not encrypt anything.</p>
        </div>
      </Sheet>}
    </DeskContext>
  );
}

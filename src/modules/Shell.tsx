import { Alarm } from './Alarm.tsx';
import type { Alert } from '../shop/plan.ts';
import { NowPrinting } from './NowPrinting.tsx';
import { contactOf } from '../shop/contact.ts';
import { words } from '../shop/languages.ts';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { View } from '../shop/assist.ts';
import { TOURS } from '../data/tour.ts';
import { alertsFor, nextAuto } from '../shop/plan.ts';
import { autoStart, useDb, useNow, useTrouble } from '../shop/store.ts';
import type { Person } from '../shop/types.ts';
import { AreaGlyph } from '../ui/glyphs.tsx';
import { Icon } from '../ui/Icon.tsx';
import { Mark } from '../ui/Mark.tsx';
import { useEnter, type Move } from '../ui/motion.ts';
import { useToast } from '../ui/Overlay.tsx';
import { cue, SoundButton } from '../ui/Sound.tsx';
import { TourButton } from '../ui/Tour.tsx';
import { newsFor, unread } from '../shop/news.ts';
import { Ask } from './Ask.tsx';
import { Decide } from './Decide.tsx';
import { Flow } from './Flow.tsx';
import { Inbox } from './Inbox.tsx';
import { Learning, Research } from './Learning.tsx';
import { Search } from './Search.tsx';
import { Home } from './Home.tsx';
import { Messages } from './Messages.tsx';
import { areaOf, areasFor, canOpen, DeskContext, TITLES, useDesk, type Place } from './nav.tsx';
import { NewOrder } from './NewOrder.tsx';
import { OrderPage } from './OrderPage.tsx';
import { Orders } from './Orders.tsx';
import { Plan } from './Plan.tsx';
import { Products } from './Products.tsx';
import { Progress } from './Progress.tsx';
import { Settings } from './Settings.tsx';
import { Stock } from './Stock.tsx';
import { Team } from './Team.tsx';
import { Till } from './Till.tsx';

const PAGES = {
  home: Home, new: NewOrder, orders: Orders, order: OrderPage, messages: Messages, till: Till, products: Products, stock: Stock, plan: Plan, team: Team, progress: Progress, inbox: Inbox, flow: Flow, decide: Decide, learning: Learning, research: Research, settings: Settings, latch: Ask,
} satisfies Record<View, () => ReactNode>;
/** Each page arrives its own way, so moving between them has a direction. */
const MOVES: Readonly<Partial<Record<View, Move>>> = { home: 'rise', inbox: 'left', flow: 'wipe', new: 'zoom', orders: 'left', order: 'rise', messages: 'right', team: 'left', till: 'drop', products: 'tilt', stock: 'left', plan: 'wipe', progress: 'tilt', decide: 'rise', learning: 'zoom', research: 'left', settings: 'drop' };
/** Flat greens, blues and limes. A face should be a plain chip, not a picture of light. */
export const CHIPS = [['#123f33', '#8ff0c6'], ['#33420f', '#d9f58a'], ['#0f3a4a', '#98dcf5'], ['#1d3b1f', '#a8e6a0'], ['#16324f', '#a5c9f7'], ['#3d3a12', '#f0e08a']] as const;
export const Face = ({ person, size = 30 }: { readonly person: Pick<Person, 'name' | 'tint'>; readonly size?: number }) => (
  <span className="face" style={{ background: CHIPS[person.tint % CHIPS.length]![0], color: CHIPS[person.tint % CHIPS.length]![1], width: size, height: size, fontSize: size * 0.4 }} aria-hidden="true">{person.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>
);

/** Turns what changed into a short notice, once per change, and lets Klərvoians start the next clear job. */
function Watcher() {
  const now = useNow();
  const say = useToast();
  const { me, go, db, place } = useDesk();
  const known = useRef<ReadonlySet<string> | null>(null);
  const [alarm, setAlarm] = useState<readonly Alert[]>([]);
  const list = alertsFor(db, me, now);
  const key = list.filter((a) => a.hot).map((a) => a.id).join();
  useEffect(() => {
    const hot = list.filter((a) => a.hot);
    const before = known.current;
    known.current = new Set(hot.map((a) => a.id));
    // On the first look of a visit, what is already urgent rings once; after that, only what is new.
    const seen = `latch.alarm.${me.id}`;
    let first = false;
    if (!before) try { first = !sessionStorage.getItem(seen); sessionStorage.setItem(seen, '1'); } catch { /* no storage, no greeting */ }
    const fresh = before ? hot.filter((a) => !before.has(a.id)) : first ? hot : [];
    if (!fresh.length || me.prefs.quiet) return;
    // The screen is for what this person can act on and is not already looking at. The rest is a notice.
    const loud = fresh.filter((a) => !(place.view === 'order' && place.arg === a.order) && (me.role !== 'customer' || a.id.endsWith('ask') || a.id.endsWith('hold')));
    const soft = fresh.filter((a) => !loud.includes(a));
    if (soft.length) cue('alert');
    for (const a of soft) say(a.text, 'alert', () => (a.order ? go('order', a.order) : go('stock')));
    // Added to what is already up, never instead of it.
    if (loud.length) setAlarm((old) => [...old.filter((a) => !loud.some((f) => f.id === a.id)), ...loud]);
  }, [key]);
  const news = newsFor(db, me);
  const top = news[0]?.at ?? 0;
  const heard = useRef(0);
  useEffect(() => {
    const since = heard.current;
    heard.current = top;
    // The first look only learns where the news stands.
    if (!since || top <= since || me.prefs.quiet) return;
    const fresh = news.filter((n) => n.at > since && !(place.view === 'messages' && place.arg === n.thread) && !(place.view === 'order' && place.arg === (n.thread ?? n.order)));
    for (const n of fresh.slice(0, 2)) say(`${n.who}: ${n.text.length > 90 ? `${n.text.slice(0, 88)}…` : n.text}`, n.thread ? 'chat' : 'bell', () => (n.thread ? go('messages', n.thread) : go('order', n.order)));
    if (news.some((n) => n.at > since)) cue(fresh.some((n) => n.hot) ? 'alert' : 'select');
  }, [top]);
  const due = nextAuto(db, now)?.inSeconds === 0;
  useEffect(() => {
    if (!due) return;
    const order = autoStart();
    if (order && me.role !== 'customer' && !me.prefs.quiet) say(`${order.armed?.by ?? 'Klərvoians'} started ${order.label}`, 'play', () => go('order', order.id));
  }, [due]);
  // Only what is still urgent stays on the screen.
  const live = list.filter((a) => alarm.some((x) => x.id === a.id));
  if (!live.length) return null;
  return <Alarm alerts={live} onClose={() => setAlarm([])} onOpen={(a) => { setAlarm([]); if (a.order) go('order', a.order); else go('stock'); }} />;
}
/** Two panels, as in any desk app: areas on the rail, and the pages of the open area beside it. */
const useWords = () => words(contactOf(useDesk().me)?.language);

function Rail({ view, onGo }: { readonly view: View; readonly onGo: (view: View) => void }) {
  const t = useWords();
  const { me } = useDesk();
  const areas = areasFor(me);
  const here = areaOf(me, view);
  return (
    <nav className="dock" aria-label="Areas">
      <button type="button" className="dock-brand" aria-label="Klərvoians, go to Today" onClick={() => onGo('home')}><Mark size={22} /></button>
      {areas.map((a) => <button key={a.id} type="button" data-tone={a.tone} aria-current={a === here ? 'true' : undefined} onClick={() => onGo(a.views[0]!)}><AreaGlyph id={a.id} /><span>{t(a.name)}</span></button>)}
      <button type="button" data-tone="apple" aria-current={view === 'latch' ? 'true' : undefined} onClick={() => onGo('latch')}><AreaGlyph id="ask" /><span>{t('Ask')}</span></button>
      <button type="button" className="dock-me" aria-label={`${me.name}, settings`} aria-current={view === 'settings' ? 'true' : undefined} onClick={() => onGo('settings')}><Face person={me} size={30} /></button>
    </nav>
  );
}
function Side({ view, onGo, onSearch, onHide, fresh }: { readonly view: View; readonly onGo: (view: View) => void; readonly onSearch: () => void; readonly onHide: () => void; readonly fresh: number }) {
  const t = useWords();
  const { me, db } = useDesk();
  const area = areaOf(me, view);
  const now = useNow();
  const views = area?.views ?? (['settings', 'latch'] as const);
  const lit = view === 'order' ? 'orders' : view;
  const waits = alertsFor(db, me, now).filter((a) => a.hot).length;
  return (
    <aside className="side" aria-label={area?.name ?? 'Klərvoians'}>
      <header><h2>{t(area?.name ?? 'Klərvoians')}</h2><button type="button" className="icon-button" aria-label="Hide this menu" onClick={onHide}><Icon name="panel" /></button></header>
      <button type="button" className="side-search" onClick={onSearch}><Icon name="search" /><span>{t('Search')}</span><kbd>Ctrl K</kbd></button>
      <nav aria-label={`${area?.name ?? 'Klərvoians'} pages`} key={area?.id ?? 'latch'}>{views.map((v, i) => <button key={v} type="button" style={{ animationDelay: `${i * 30}ms` }} aria-current={v === lit ? 'page' : undefined} onClick={() => onGo(v)}><Icon name={TITLES[v][1]} /><span>{t(TITLES[v][0])}</span>{v === 'inbox' && fresh > 0 && <b>{fresh}</b>}{v === 'home' && waits > 0 && <b data-hot>{waits}</b>}</button>)}</nav>
      <button type="button" className="side-new" onClick={() => onGo('inbox')}><Icon name="inbox" /><span>{t('What’s new')}</span>{fresh > 0 && <b>{fresh}</b>}</button>
    </aside>
  );
}
export function Shell({ me, place, onGo, onLeave, framed = false }: {
  readonly me: Person; readonly place: Place; readonly onGo: (view: View, arg?: string) => void; readonly onLeave: () => void; readonly framed?: boolean;
}) {
  const t = words(contactOf(me)?.language);
  const db = useDb();
  const trouble = useTrouble();
  const main = useRef<HTMLDivElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const inside = useCallback(() => shell.current, []);
  const view = canOpen(me, place.view) ? place.view : 'home';
  const go = useRef(onGo);
  go.current = onGo;
  const desk = useMemo(() => ({ me, db, place: { view, arg: place.arg }, go: (v: View, arg?: string) => go.current(v, arg), leave: onLeave, framed }), [me, db, view, place.arg, onLeave, framed]);
  // A question in the address is not another page, so the conversation must not restart for it.
  const pageKey = `${view}/${view === 'latch' ? '' : place.arg ?? ''}/${me.id}`;
  const enter = useEnter<HTMLDivElement>(pageKey, MOVES[view]);
  const [search, setSearch] = useState(false);
  const [small, setSmall] = useState(false);
  const fresh = unread(newsFor(db, me), me);
  const Page = PAGES[view];
  const shown = useRef('');
  useEffect(() => {
    const key = `${view}/${place.arg}`;
    if (shown.current && shown.current !== key) { main.current?.scrollTo(0, 0); main.current?.focus({ preventScroll: true }); }
    shown.current = key;
  }, [view, place.arg]);
  useEffect(() => {
    if (framed) return;
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch(true); }
      if (e.key === ',') { e.preventDefault(); go.current('settings'); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [framed]);
  return (
    <DeskContext value={desk}>
      <Watcher key={me.id} />
      <div className="shell" ref={shell} data-framed={framed || undefined} data-small={small || undefined}>
        <Rail view={view} onGo={onGo} />
        <Side view={view} onGo={onGo} onSearch={() => setSearch(true)} onHide={() => setSmall(true)} fresh={fresh} />
        <div className="stage" ref={main} id={framed ? undefined : 'main'} tabIndex={-1} role={framed ? 'region' : 'main'} aria-label={TITLES[view][0]}>
          <header className="topbar">
            {small && <button type="button" className="icon-button side-show" aria-label="Show the menu" onClick={() => setSmall(false)}><Icon name="panel" /></button>}
            <span>{areaOf(me, view) && <>{t(areaOf(me, view)!.name)}<i aria-hidden="true">/</i></>}<b>{t(TITLES[view][0])}</b></span>
            <div className="topbar-tools">
              <TourButton stops={TOURS[me.role]} scope={inside} onView={onGo} />
              <button type="button" className="icon-button only-small" aria-label="Search" onClick={() => setSearch(true)}><Icon name="search" /></button>
              <button type="button" className="icon-button" aria-label="Ask Klərvoians" title="Ask Klərvoians" onClick={() => onGo('latch')}><Icon name="spark" /></button>
              {me.role !== 'staff' && <button type="button" className="icon-button" aria-label={me.role === 'customer' ? 'New order' : 'New sale'} title={me.role === 'customer' ? 'New order' : 'New sale'} onClick={() => onGo(me.role === 'customer' ? 'new' : 'till')}><Icon name="plus" /></button>}
              <SoundButton />
              <button type="button" className="icon-button bell" aria-label={fresh ? `Notifications, ${fresh} new` : 'Notifications'} title="Notifications" onClick={() => onGo('inbox')}><Icon name="bell" />{fresh > 0 && <i key={fresh}>{fresh > 9 ? '9+' : fresh}</i>}</button>
            </div>
          </header>
          <NowPrinting />
          {trouble && <p className="trouble" role="alert"><Icon name="alert" /> {trouble}</p>}
          <div className="page" data-view={view} ref={enter} key={pageKey}><Page /></div>
        </div>
        {search && <Search onClose={() => setSearch(false)} />}
      </div>
    </DeskContext>
  );
}

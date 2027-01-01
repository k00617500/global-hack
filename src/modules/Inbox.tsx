import { useFilter } from '../ui/Filter.tsx';
import { useEffect, useState } from 'react';
import { dayOf, timeOf } from '../shop/access.ts';
import { newsFor, unread } from '../shop/news.ts';
import { alertsFor } from '../shop/plan.ts';
import { updatePerson, useNow } from '../shop/store.ts';
import { Kpi, Kpis } from '../ui/charts.tsx';
import { Empty } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { useDesk } from './nav.tsx';

/** Everything that happened while this person was looking elsewhere. Opening it marks it as read. */
export function Inbox() {
  const { db, me, go } = useDesk();
  const now = useNow();
  const news = newsFor(db, me);
  // What was new when the page opened stays marked until the person leaves.
  const [since] = useState(me.prefs.seen ?? 0);
  const fresh = unread(news, me);
  useEffect(() => { if (fresh) updatePerson(me.id, { seen: Date.now() }); }, [fresh, me.id]);
  const hot = alertsFor(db, me, now).filter((a) => a.hot);
  const { show, bar, matches } = useFilter(me.id, 'inbox', [['all', 'All'], ['messages', 'Messages'], ['orders', 'Order updates']] as const);
  const shown = news.filter((n) => (show === 'all' || (show === 'messages') === !!n.thread) && matches(`${n.who} ${n.text}`));
  const days = [...new Set(shown.map((n) => dayOf(n.at)))];
  return (
    <>
      <header className="page-head" data-in><h1>Notifications</h1></header>
      <Kpis>
        <Kpi name="New since last time" value={String(news.filter((n) => n.at > since).length)} note="Marked with a dot below" />
        <Kpi name="Need an answer" value={String(hot.length)} note={hot[0]?.text ?? 'Nothing is waiting on you'} tone={hot.length ? 'bad' : undefined} />
        <Kpi name="Messages" value={String(news.filter((n) => n.thread).length)} note="From people on your orders" />
      </Kpis>
      {news.length > 0 && bar}
      {!shown.length && <Empty icon="bell" title={news.length ? 'Nothing matches' : 'Nothing has happened yet'} />}
      {days.map((d) => <section className="panel news" key={d} data-in><h3>{d}</h3><ul role="list">{shown.filter((n) => dayOf(n.at) === d).map((n) => (
        <li key={n.id}><button type="button" data-new={n.at > since || undefined} data-hot={n.hot || undefined} onClick={() => (n.thread ? go('messages', n.thread) : go('order', n.order))}><Icon name={n.hot ? 'alert' : n.thread ? 'chat' : 'press'} /><span><b>{n.who}</b><small>{n.text}</small></span><time>{timeOf(n.at)}</time></button></li>))}</ul></section>)}
      <p className="muted small">Open tabs in this browser hear of a change at once. Other devices do not share this shop’s records yet.</p>
    </>
  );
}

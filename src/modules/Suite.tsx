import { money } from '../shop/catalog.ts';
import { newsFor, unread } from '../shop/news.ts';
import { pressPlan, stockPlans } from '../shop/plan.ts';
import { stageOf } from '../shop/run.ts';
import { dutyOf, operators, presence } from '../shop/team.ts';
import { Icon, type IconName } from '../ui/Icon.tsx';
import type { View } from '../shop/assist.ts';
import { useDesk } from './nav.tsx';

/** The owner's front desk: every part of the shop in one place, each with what is waiting there. */
export function Suite({ now }: { readonly now: number }) {
  const { db, me, go } = useDesk();
  const fresh = unread(newsFor(db, me), me);
  const queued = pressPlan(db, me, now).smart.slots.length;
  const printing = db.orders.filter((o) => stageOf(o, now) === 'printing').length;
  const asking = db.orders.filter((o) => o.hold === 'question' && o.stage === 'queued').length;
  const team = operators(db);
  const here = team.filter((p) => presence(dutyOf(db, p.id), now) === 'in').length;
  const low = stockPlans(db, now).filter((s) => s.status !== 'fine').length;
  const open = db.orders.filter((o) => !['collected', 'cancelled'].includes(stageOf(o, now)));
  const tiles: readonly (readonly [View, IconName, string, string, number])[] = [
    ['messages', 'chat', 'Inbox', asking ? `${asking} waiting for a yes or no` : 'Every order’s conversation', asking],
    ['inbox', 'bell', 'Notifications', fresh ? `${fresh} new` : 'All caught up', fresh],
    ['plan', 'plan', 'Planner', `${queued} to print, ${printing} on the press`, 0],
    ['orders', 'box', 'Orders', `${open.length} open, ${money(open.reduce((s, o) => s + o.total, 0), false)}`, 0],
    ['progress', 'progress', 'Insights', 'Sales, timing and results', 0],
    ['products', 'till', 'Catalogue', 'Products and prices', 0],
    ['stock', 'stock', 'Inventory', low ? `${low} running low` : 'Enough on the shelves', low],
    ['team', 'users', 'Team', `${here} of ${team.length} clocked in`, 0],
  ];
  return (
    <nav className="suite" data-in aria-label="Business suite">
      {tiles.map(([view, icon, title, note, badge]) => <button key={view} type="button" onClick={() => go(view)}><Icon name={icon} size={20} /><span><b>{title}</b><small>{note}</small></span>{badge > 0 && <i>{badge}</i>}</button>)}
    </nav>
  );
}

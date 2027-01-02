import { openRequest } from '../shop/advise.ts';
import { advise } from '../shop/advisory.ts';
import { fit, money, productOf, quote } from '../shop/catalog.ts';
import { ANSWERED, describe, EXTRAS_ANSWERED, notice, openRevision, QUANTITY_ANSWERED } from '../shop/revise.ts';
import { change, current, say } from '../shop/store.ts';
import type { Order, Stage } from '../shop/types.ts';
import { once } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { useDesk } from './nav.tsx';

/** A follow-up about quantity, size or extras, with the answers that are still possible as buttons. */
export function RevisionCard({ order, stage }: { readonly order: Order; readonly stage: Stage }) {
  const { db, me, go } = useDesk();
  const asked = openRevision(order, db.messages);
  if (!asked || stage === 'collected' || stage === 'cancelled' || me.role === 'staff') return null;
  const mine = me.id === order.customer;
  const waiting = order.stage === 'queued';
  const wanted = asked.quantity ?? (asked.more ? order.quantity + asked.more : undefined);
  // The shop sells in set steps, so the figure offered is the one it would really take.
  const total = wanted ? fit(productOf(order.product), wanted) : undefined;
  const price = total ? quote(productOf(order.product), total).total : undefined;
  const addOns = [asked.size && `size ${asked.size}`, ...asked.extras].filter(Boolean).join(', ');
  const advice = advise(asked, stage, order.quantity, asked.rest);
  // Finishing is done after the press, so the shop can still take it however far the run has got.
  const finishing = asked.extras.length > 0 && advice.press.length === 0;
  /** Records one answer. Only the customer's own press lets the job go, and only when nothing else is open. */
  const answer = (head: string, what: string, why: string) => {
    say(order.id, me.id, notice(head, what, why));
    const now = current().orders.find((o) => o.id === order.id)!;
    if (mine && !openRequest(now, current().messages) && !openRevision(now, current().messages)) change(order.id, { kind: 'settled' }, me.id);
  };
  const apply = () => { if (total && change(order.id, { kind: 'quantity', quantity: total, from: order.quantity }, me.id)) answer(QUANTITY_ANSWERED, `${total} in total, ${money(price!)}.`, 'printing had not started, so the same order was repriced. It prints once.'); };
  const extra = total && total > order.quantity ? total - order.quantity : asked.more;
  return (
    <section className="panel revision" data-in aria-label="Requested change">
      <p className="muted small">Change asked for: Klərvoians advises</p>
      <h2>{describe(asked)}</h2>
      <p className="advice" data-verdict={advice.verdict}>{advice.say}{waiting && order.hold ? ' The job is paused until this is answered.' : ''}</p>
      {advice.after.length > 0 && <dl className="advice-facts"><div><dt>Added cost, estimate</dt><dd>{money(advice.cost)}</dd></div><div><dt>Added time</dt><dd>{advice.minutes} min</dd></div><div><dt>Reprint</dt><dd>None</dd></div></dl>}
      {total && waiting && order.paid && <p className="small">This order is already paid, so its quantity stays. Order extra copies separately.</p>}
      {total && waiting && !order.paid && <p><b>{order.quantity} at {money(order.total)}</b> <Icon name="arrow" size={14} /> <b>{total} at {money(price!)}</b>{total !== wanted && ` (the shop sells this in steps, so ${wanted} becomes ${total})`}</p>}
      <div className="row">
        {waiting && total && !order.paid && mine && <button type="button" className="primary" onClick={once(apply)}>Yes, make it {total} and print</button>}
        {(waiting || finishing) && (asked.size || asked.extras.length > 0) && me.role === 'shop' && <button type="button" className="primary" onClick={once(() => answer(EXTRAS_ANSWERED, `${addOns} accepted.`, finishing ? `it is done after the press, so nothing is reprinted. About ${money(advice.cost)} more, which the shop confirms.${order.hold ? ' It prints once the customer says go.' : ''}` : `the job has not started, so the shop can still do it. The shop will confirm any extra cost.${order.hold ? ' It prints once the customer says go.' : ''}`))}>Accept</button>}
        {(waiting || finishing) && (asked.size || asked.extras.length > 0) && me.role === 'shop' && <button type="button" onClick={once(() => answer(EXTRAS_ANSWERED, 'it prints as ordered.', 'the shop cannot do that on this job.'))}>Cannot do it</button>}
        {waiting && mine && <button type="button" onClick={once(() => answer(ANSWERED, 'keep the order as it was.', 'the customer chose not to change it.'))}>Keep it as it was and print</button>}
        {(!waiting || order.paid) && stage !== 'live' && mine && extra && <button type="button" className="primary" onClick={once(() => { answer(ANSWERED, `${extra} more go on a separate order.`, 'the press may already have this job. Changing it could print the first copies twice.'); go('new', `${order.product}*${extra}`); })}>Order {extra} more separately</button>}
        {!waiting && !(finishing && me.role === 'shop') && <button type="button" onClick={once(() => answer(ANSWERED, 'this run stays as it is.', stage === 'live' ? 'the press has not confirmed this order yet, so nothing else is ordered.' : 'it has already started or finished, so it cannot change.'))}>Dismiss</button>}
      </div>
      {(waiting || finishing) && mine && (asked.size || asked.extras.length > 0) && <p className="muted small">The shop answers size and extras.</p>}
    </section>
  );
}

import { canSee, timeOf } from '../shop/access.ts';
import { productOf } from '../shop/catalog.ts';
import { etaOf } from '../shop/eta.ts';
import { inkNow, stageOf } from '../shop/run.ts';
import { useNow } from '../shop/store.ts';
import { Icon } from '../ui/Icon.tsx';
import { useDesk } from './nav.tsx';

/** What is on the one press right now. A customer learns the product only for their own job. */
export function NowPrinting() {
  const { db, me, go } = useDesk();
  const now = useNow();
  const order = db.orders.find((o) => stageOf(o, now) === 'printing');
  if (!order) return null;
  const eta = etaOf(db, order, now);
  const at = eta?.at;
  const left = at === undefined ? 0 : Math.max(1, Math.ceil((at - now) / 60_000));
  const finish = at === undefined ? eta?.headline ?? '' : `Finishes about ${timeOf(at)}, in ${left} min`;
  if (!canSee(me, order)) return <p className="now-printing" role="status"><i aria-hidden="true" /> <span>The press is busy with another job. {finish}</span></p>;
  return (
    <button type="button" className="now-printing" onClick={() => go('order', order.id)}>
      <i aria-hidden="true" /><span role="status"><b>Printing now:</b> {order.quantity} × {productOf(order.product).name.toLowerCase()}, {inkNow(order, now)}, {order.label} ({order.id}){finish && <small>{finish}</small>}</span><Icon name="arrow" size={16} />
    </button>
  );
}

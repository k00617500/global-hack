import { formatClock } from '../engine/clock.ts';
import type { OrderView } from '../engine/orders.ts';
import { Ping } from '../ui/Ping.tsx';
import type { Decision } from '../engine/policy.ts';

interface Props {
  readonly decision: Decision;
  readonly orders: readonly OrderView[];
}

const STATE_LABEL: Record<OrderView['state'], string> = {
  unknown: 'Unknown: no final reply',
  queued: 'Queued: not final',
  started: 'Started: on the press',
  cancelled: 'Cancelled: will not print',
  rejected: 'Rejected: never printed',
  conflict: 'Contradictory replies',
};

export function DecisionPanel({ decision, orders }: Props) {
  return (
    <section className="panel decision" aria-labelledby="decision-title">
      {orders.some((o) => o.state === 'started') && <Ping title="Press has started">Too late to change. Nothing new will be ordered.</Ping>}
      <p className="eyebrow">Agent decision</p>
      <h2 id="decision-title" aria-live="polite">
        {decision.headline}
      </h2>
      <dl>
        <dt>What I can tell the producer</dt>
        <dd className="promise">{decision.promise}</dd>
        <dt>Risk that remains</dt>
        <dd>{decision.risk}</dd>
      </dl>
      <h3>Order evidence</h3>
      <ul className="order-list" role="list">
        {orders.map((order) => (
          <li key={order.ref}>
            <strong className="order-name">{order.ref}<span>{order.colour}</span></strong>
            <dl><dt>Shop status</dt><dd>{STATE_LABEL[order.state]}</dd></dl>
            <dl><dt>Cancel requested</dt><dd className="mono">{order.cancelSentAt === null ? 'No' : formatClock(order.cancelSentAt)}</dd></dl>
          </li>
        ))}
      </ul>
    </section>
  );
}

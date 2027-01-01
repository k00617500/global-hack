import { formatClock } from '../engine/clock.ts';
import type { OrderView } from '../engine/orders.ts';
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
    <section className="decision" aria-labelledby="decision-title">
      <h2 id="decision-title" aria-live="polite">
        {decision.headline}
      </h2>
      <dl>
        <dt>What I can tell the producer</dt>
        <dd className="promise">{decision.promise}</dd>
        <dt>Risk that remains</dt>
        <dd>{decision.risk}</dd>
      </dl>
      <div className="table-scroll">
        <table>
          <caption className="sr-only">What the log proves about each order</caption>
          <thead>
            <tr>
              <th scope="col">Order</th>
              <th scope="col">Colour</th>
              <th scope="col">What the shop has proved</th>
              <th scope="col">Cancel asked</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.ref}>
                <th scope="row" className="mono">
                  {order.ref}
                </th>
                <td>{order.colour}</td>
                <td>{STATE_LABEL[order.state]}</td>
                <td className="mono">{order.cancelSentAt === null ? 'No' : formatClock(order.cancelSentAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

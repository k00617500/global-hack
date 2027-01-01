import { ordersFor } from './access.ts';
import { alertsFor, pressPlan, stockPlans } from './plan.ts';
import type { Db, Person } from './types.ts';

/** The questions Klərvoians itself suggests, answered from the records when there is no model to ask. */
export function explain(question: string, db: Db, me: Person, now: number): string | undefined {
  const q = question.toLowerCase();
  const team = me.role !== 'customer';
  if (/second (order|one)|(print|order|send)\w*\b.*\b(twice|double)|double[- ]print|reprint/.test(q)) {
    return 'Silence is not a no. The first order may be at the press with only its reply lost, so a second one could print your job twice. I order again only after the press confirms the earlier one will not print.';
  }
  if (/suggest|(which|what) ink (should|would)|inks? for/.test(q)) {
    return /winter|night|holiday|december/.test(q)
      ? 'For a winter market I would try Navy with Gold as the second choice, or Forest with Cream. Dark inks read well under market lights.'
      : 'Teal and Navy are safe on most artwork. Coral or Gold stand out from across a room. You can see each one on the product before ordering.';
  }
  if (!team) return undefined;
  const p = pressPlan(db, me, now);
  if (/group|wash|press plan|in this order|by ink/.test(q)) {
    const saved = p.fifo.wash - p.smart.wash;
    return `Every change of ink means washing the press, so jobs in one ink run back to back unless a due date needs them sooner. ${p.smart.slots.length ? `Today’s plan takes ${p.smart.wash} minutes of washing against ${p.fifo.wash} in arrival order${saved > 0 ? `, which saves ${saved}` : ''}.` : 'The queue is empty right now.'}`;
  }
  if (/handover|next shift|note for/.test(q)) {
    const mine = ordersFor(db, me);
    const next = p.smart.slots.slice(0, 3).map((s) => `${s.id} ${mine.find((o) => o.id === s.id)?.label ?? ''}`.trim());
    const low = stockPlans(db, now).filter((s) => s.status === 'low').map((s) => s.name);
    const alerts = [...new Set(alertsFor(db, me, now).map((a) => a.text))].slice(0, 2);
    return [`Handover note.`, `Next on the press: ${next.join(', ') || 'nothing waiting'}.`, `Running low: ${low.join(', ') || 'nothing'}.`, `Watch: ${alerts.join('. ') || 'nothing urgent'}.`].join('\n');
  }
  return undefined;
}

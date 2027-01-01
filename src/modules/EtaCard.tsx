import { timeOf } from '../shop/access.ts';
import { etaOf } from '../shop/eta.ts';
import type { Order } from '../shop/types.ts';
import { useDesk } from './nav.tsx';

/** The estimate, with the sum it came from, so anyone can see why. */
export function EtaCard({ order, now }: { readonly order: Order; readonly now: number }) {
  const { db } = useDesk();
  const eta = etaOf(db, order, now);
  if (!eta) return null;
  return (
    <section className="panel eta" data-in aria-label="Estimated production time">
      <p className="muted small">Estimated production time</p>
      <h2>{eta.headline}{eta.at !== undefined && eta.steps.length > 0 && <small> around {timeOf(eta.at)}</small>}</h2>
      {eta.steps.length > 0 && <ul role="list">{eta.steps.map((s) => <li key={s.label}><span>{s.label}</span><b>{s.minutes} min</b></li>)}</ul>}
      {eta.notes.map((n) => <p key={n} className="small">{n}</p>)}
    </section>
  );
}

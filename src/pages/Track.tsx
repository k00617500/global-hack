import { dayOf, timeOf, when } from '../shop/access.ts';
import { basicOf, money, STAGE_NAMES } from '../shop/catalog.ts';
import { decodeTicket } from '../shop/ticket.ts';
import { Swatch } from '../ui/fields.tsx';
import { InkField } from '../ui/InkField.tsx';
import { Brand } from '../ui/Mark.tsx';
import { Viewer } from '../ui/Product.tsx';

/** What a scanned code opens. Everything shown comes from the link itself. */
export function Track({ code }: { readonly code: string }) {
  const t = decodeTicket(code);
  if (!t) return <main id="main" tabIndex={-1} className="lost"><Brand /><h1>This code is not complete</h1><p className="muted">Scan it again, or ask for a new link.</p><a className="button primary" href="#">Go to Klərvoians</a></main>;
  return (
    <main id="main" tabIndex={-1} className="ticket"><InkField /><Brand /><Viewer shape={basicOf(t.product).shape} ink={t.ink} label={t.label} />
      <section><p className="muted">{t.id}</p><h1>{t.label}</h1><strong>{STAGE_NAMES[t.stage]}</strong>
        <dl><div><dt>Quantity</dt><dd>{t.quantity} {(t.name ?? basicOf(t.product).name).toLowerCase()}</dd></div><div><dt>Ink</dt><dd><Swatch ink={t.ink} /> {t.ink}</dd></div><div><dt>Needed</dt><dd>{when(t.due, Date.now())}</dd></div><div><dt>Total</dt><dd>{money(t.total)}</dd></div></dl>
        <p className="muted small">As it was on {dayOf(t.at)}, {timeOf(t.at)}. The link carries a copy, so it does not update and it is not proof of payment.</p></section></main>
  );
}

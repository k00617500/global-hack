import { useState } from 'react';
import { advise, noteFor, openRequest, type Key } from '../shop/advise.ts';
import { nameOf } from '../shop/access.ts';
import { readMessage } from '../shop/ask.ts';
import { productOf } from '../shop/catalog.ts';
import { pressPlan } from '../shop/plan.ts';
import { change, say } from '../shop/store.ts';
import type { Order, Stage } from '../shop/types.ts';
import { once } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { useToast } from '../ui/Overlay.tsx';
import { Photo } from '../ui/Product.tsx';
import { cue } from '../ui/Sound.tsx';
import { useDesk } from './nav.tsx';

/** The decision card: what was asked, a preview, what is advised and why, and the keys that act on it. */
export function Advisor({ order, stage, now }: { readonly order: Order; readonly stage: Stage; readonly now: number }) {
  const { db, me } = useDesk();
  const toast = useToast();
  const [guess, setGuess] = useState<{ readonly at: number; readonly ink: string | undefined; readonly by: string }>();
  const [busy, setBusy] = useState(false);
  const found = openRequest(order, db.messages);
  if (!found || order.stage === 'live') return null;
  const asked = !found.ink && guess?.at === found.at && guess.ink ? { ...found, ink: guess.ink } : found;
  const mine = me.id === order.customer;
  const ink = asked.ink;
  const washes = stage === 'queued' && ink && me.role !== 'customer' ? {
    now: pressPlan(db, me, now).smart.wash,
    then: pressPlan({ ...db, orders: db.orders.map((o) => (o.id === order.id ? { ...o, ink } : o)) }, me, now).smart.wash,
  } : undefined;
  const advice = advise(order, stage, asked, mine, washes);
  const shape = productOf(order.product).shape;
  const image = db.designs.find((d) => d.id === order.design)?.image;
  const act = (key: Key) => {
    if (key === 'approve' && (!ink || !change(order.id, { kind: 'ink', ink }, me.id))) { toast('That could not be changed. The order may have moved on.', 'alert'); return; }
    if (key === 'keep' && order.hold === 'question') change(order.id, { kind: 'resume' }, me.id);
    say(order.id, me.id, noteFor(key, order, ink, stage));
    if (key === 'approve') cue('done');
    toast(key === 'approve' ? `It will print once, in ${ink}` : key === 'keep' ? `Staying in ${order.ink}` : `Sent to ${nameOf(db, order.customer)}`);
  };
  const askModel = () => {
    setBusy(true);
    readMessage(found.text, order.ink)
      .then((r) => { setGuess({ at: found.at, ink: r.artwork, by: r.model }); if (!r.artwork) toast('The model could not name an ink either.'); })
      .catch((e: unknown) => toast(e instanceof Error ? e.message : 'The model did not answer.', 'alert'))
      .finally(() => setBusy(false));
  };
  return (
    <section className="panel decision" data-in data-verdict={advice.verdict} aria-label="Decision needed">
      <header><Icon name={advice.verdict === 'locked' ? 'pause' : advice.verdict === 'checking' ? 'clock' : 'spark'} /><div><small>{nameOf(db, asked.from)} asked</small><q>{asked.text}</q></div></header>
      {ink && ink !== order.ink && <div className="decision-pair">
        <figure><Photo shape={shape} ink={order.ink} label={order.label} image={image} /><figcaption>Now: {order.ink}</figcaption></figure>
        <figure data-asked><Photo shape={shape} ink={ink} label={order.label} image={image} /><figcaption>Preview: {ink}{image ? ' (your picture keeps its own colours)' : ''}</figcaption></figure>
      </div>}
      <div><h3>{advice.headline}</h3><ul>{advice.reasons.map((r) => <li key={r}>{r}</li>)}</ul></div>
      <div className="row">
        {advice.options.map((o, i) => <button key={o.key} type="button" className={i === 0 ? 'primary' : undefined} onClick={once(() => act(o.key))}>{o.label}</button>)}
        {!found.ink && stage === 'queued' && me.prefs.ai && db.people.find((p) => p.id === asked.from)?.prefs.ai !== false && <button type="button" disabled={busy} onClick={askModel}>{busy ? 'Reading…' : 'Ask Gemini or Mistral to read it'}</button>}
      </div>
      <small className="muted">Advice only. Nothing changes until someone presses a key.{guess?.at === found.at && guess.ink ? ` Ink suggested by ${guess.by}.` : ''}</small>
    </section>
  );
}

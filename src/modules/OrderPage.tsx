import { useState } from 'react';
import { time, type Edit, type Envelope } from '../engine/operation.ts';
import { canSee, clockText, nameOf, timeOf, when } from '../shop/access.ts';
import { chance } from '../shop/assist.ts';
import { abilities, readLocally, readMessage } from '../shop/ask.ts';
import { INK_NAMES, money, productOf, STAGE_NAMES } from '../shop/catalog.ts';
import { frameOf, inkNow, runOf, stageOf, type FrameNow } from '../shop/run.ts';
import { advance, approve, assign, instruct, nextStep, pressEvent, resend, swapDesign, useNow } from '../shop/store.ts';
import type { Order, Stage } from '../shop/types.ts';
import { Empty, InkPicker, inkFill, once, Select, Swatch, Toggle } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { InkField } from '../ui/InkField.tsx';
import { Mark } from '../ui/Mark.tsx';
import { useToast } from '../ui/Overlay.tsx';
import { Viewer } from '../ui/Product.tsx';
import { Qr } from '../ui/Qr.tsx';
import { Invoice, linkFor } from './Invoice.tsx';
import { Composer, Thread } from './Messages.tsx';
import { useDesk } from './nav.tsx';
import { StageTag } from './Orders.tsx';

type Frame = FrameNow;
const JOB_WORDS = { unknown: 'No reply yet', queued: 'In the press queue', started: 'On the press', cancelled: 'Cancelled for certain', rejected: 'Rejected for certain', conflict: 'Conflicting replies' } as const;

/** One tick per slice of time. Tall ticks are things that happened; the lit part is time already gone. */
export function Timeline({ frame, at, duration, start }: { readonly frame: Frame; readonly at: number; readonly duration: number; readonly start: string }) {
  const n = 72;
  const marks = new Set(frame.log.filter((e) => e.at <= duration).map((e) => Math.min(n - 1, Math.floor((e.at / duration) * n))));
  return <div className="timeline"><div aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} data-past={i / n <= at / duration || undefined} data-mark={marks.has(i) || undefined} />)}</div><p><span>{time({ start }, 0)}</span><span>Changes close {time({ start }, duration)}</span></p></div>;
}
function Hero({ order, frame, left, duration, start }: { readonly order: Order; readonly frame: Frame; readonly left: number; readonly duration: number; readonly start: string }) {
  const now = useNow();
  const odds = chance(order, now);
  return (
    <section className="live-hero" data-in>
      <InkField ink={inkNow(order, now)} mode="flute" />
      <div className="live-top"><Mark size={30} state={left > 0 ? 'wait' : 'rest'} flat /><StageTag stage={stageOf(order, now)} /></div>
      <p className="live-clock" role="timer" aria-label={`${left > 0 ? clockText(left) : 'No time'} left for changes`}>{left > 0 ? clockText(left) : 'Closed'}</p>
      <h1 aria-live="polite">{frame.decision.reason}</h1>
      <Timeline frame={frame} at={duration - left} duration={duration} start={start} />
      {odds !== undefined && left > 0 && <p className="odds">Going by past orders, {Math.round(odds * 100)}% have started by now. Latch never acts on a guess.</p>}
    </section>
  );
}
function Attempts({ frame }: { readonly frame: Frame }) {
  return <ol className="attempts" role="list">{frame.jobs.map((j, i) => <li key={i} data-state={j.state}><span style={inkFill(j.artwork)} /><div><b>{j.artwork}</b><small>{JOB_WORDS[j.state]}{j.cancelAt !== undefined && j.state !== 'cancelled' && (j.refused ? ', cancel refused' : ', cancel requested')}</small></div><em>{i ? 'Replacement' : 'Original'}</em></li>)}</ol>;
}
const SAY: Readonly<Record<string, (ink: string) => string>> = { switch: (i) => `Switch to ${i} if that is still possible`, keep: () => 'Keep the original', stop: () => 'Stop. I want nothing printed', hold: () => 'Hold. No new batch', clarify: () => 'Unclear. Latch will ask and change nothing' };
function Change({ order, frame }: { readonly order: Order; readonly frame: Frame }) {
  const { me } = useDesk();
  const say = useToast();
  const config = order.live!.config;
  const [ink, setInk] = useState(config.alternative);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [read, setRead] = useState<Edit | null>(null);
  const send = (e: Edit) => { if (!instruct(order.id, e)) { say('That was not saved, so nothing changed. This browser is out of space.', 'alert'); return; } setText(''); setRead(null); };
  const understand = async () => {
    const words = text.trim();
    setBusy(true);
    try {
      // Known phrases have one exact meaning, so they never need a model.
      const exact = readLocally(words, config, frame.intent);
      const useModel = exact.goal === 'clarify' && me.prefs.ai && (await abilities()).ai;
      setRead(useModel ? await readMessage(words, config.initial) : exact);
    } catch { setRead(readLocally(words, config, frame.intent)); } finally { setBusy(false); }
  };
  const needsYes = frame.decision.action === 'ask' && frame.intent.goal !== 'clarify';
  return (
    <section className="panel change" data-in>
      <h2>Changed your mind?</h2>
      {needsYes && <button type="button" className="primary big" onClick={() => approve(order.id)}><Icon name="check" /> Yes, print {frame.intent.preferred}</button>}
      <InkPicker label="Switch to" value={ink} inks={INK_NAMES.filter((i) => i !== config.initial)} onChange={setInk} />
      <div className="row"><button type="button" className="primary" onClick={() => send({ text: `Switch to ${ink} if safe`, goal: 'switch', artwork: ink, cancel: config.cancel })}>Switch to {ink}</button>
        <button type="button" onClick={() => send({ text: 'Keep the original', goal: 'keep' })}>Keep {config.initial}</button><button type="button" onClick={() => send({ text: 'Stop', goal: 'stop', cancel: config.cancel })}>Stop printing</button></div>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); if (text.trim()) void understand(); }}><input aria-label="Or say it your way" placeholder="Or say it your way" value={text} maxLength={280} readOnly={busy} onChange={(e) => { setText(e.target.value); setRead(null); }} /><button className="icon-button primary" aria-label="Read my message" disabled={busy || !text.trim()}>{busy ? <Mark size={18} state="wait" flat /> : <Icon name="up" />}</button></form>
      <small className="muted">{me.prefs.ai ? 'Your words may go to Mistral to be understood. Nothing changes until you confirm.' : 'Read on this device. Nothing changes until you confirm.'}</small>
      {read && <div className="reading" role="status"><p>Latch read that as</p><b>{SAY[read.goal ?? 'clarify']!(read.artwork ?? '')}</b>{(read.goal === 'stop' || (read.goal === 'switch' && !config.cancel)) && <small>{config.cancel && (read.cancel ?? frame.intent.cancel) ? `Latch will ask the press to cancel ${config.initial}.` : `${config.initial} will not be cancelled, so it may still print.`}</small>}<div className="row">{read.goal === 'switch' && config.cancel
        ? <><button type="button" className={read.cancel === false ? '' : 'primary'} onClick={() => send({ ...read, cancel: true })}>Cancel {config.initial} if possible</button><button type="button" className={read.cancel === false ? 'primary' : ''} onClick={() => send({ ...read, cancel: false })}>Only if {config.initial} cannot run</button></>
        : <button type="button" className="primary" onClick={() => send(read)}>That’s right</button>}<button type="button" onClick={() => setRead(null)}>No</button></div></div>}
    </section>
  );
}
function PressDesk({ order, frame, truth }: { readonly order: Order; readonly frame: Frame; readonly truth: readonly string[] }) {
  const [drop, setDrop] = useState(false);
  const target = frame.jobs.length - 1;
  const state = truth[target];
  const job = frame.jobs[target]!;
  const lost = state !== 'unknown' && state !== job.state && job.state !== 'conflict';
  const moves: readonly (readonly [Envelope['status'], string])[] = [
    ...(state === 'unknown' ? [['queued', 'Queued it'], ['started', 'Press started'], ['rejected', 'Cannot print it']] as const : []),
    ...(state === 'queued' ? [['started', 'Press started']] as const : []),
    ...(job.cancelAt !== undefined && (state === 'queued' || state === 'unknown') ? [['ack', 'Got the cancel request'], ['cancelled', 'Cancelled it']] as const : []),
    ...(job.cancelAt !== undefined && state !== 'cancelled' && state !== 'rejected' && !job.refused ? [['refused', 'Too late to cancel']] as const : []),
  ];
  return (
    <section className="panel press-desk" data-in>
      <h2>You are the press</h2><p className="muted">{job.cancelAt !== undefined && state !== 'started' ? 'Latch asked you to cancel this one.' : `${order.quantity} in ${job.artwork}. What happened?`}</p>
      <div className="press-keys">{moves.map(([status, label]) => <button key={status} type="button" data-status={status} onClick={() => pressEvent(order.id, target, status, drop)}>{label}</button>)}{lost && <button type="button" onClick={() => resend(order.id, target)}><Icon name="reset" /> Send the last reply again</button>}{!moves.length && <p>{lost ? 'You finished this one, but Latch never heard.' : 'This one is settled.'}</p>}</div>
      <Toggle label="Lose the reply" note="It happens on the press, but the message never arrives." on={drop} onChange={setDrop} />
    </section>
  );
}
const FLOW: readonly Stage[] = ['queued', 'printing', 'ready', 'collected'];
export function OrderPage() {
  const { db, me, place, go } = useDesk();
  const now = useNow();
  const [invoice, setInvoice] = useState(0);
  const [opened] = useState(now);
  const order = db.orders.find((o) => o.id === place.arg);
  if (!order || !canSee(me, order)) return <Empty icon="box" title="That order is not here"><button type="button" onClick={() => go('orders')}>See orders</button></Empty>;
  const stage = stageOf(order, now);
  const run = runOf(order, now);
  const frame = run && frameOf(run);
  const ink = inkNow(order, now);
  const image = db.designs.find((d) => d.id === order.design)?.image;
  const live = order.stage === 'live' && run && frame;
  const left = run ? run.config.duration - run.now : 0;
  const step = nextStep(stage);
  const mine = db.designs.filter((d) => d.owner === order.customer && (!d.retired || d.id === order.design));
  const team = db.people.filter((p) => p.role === 'staff');
  const canAdvance = step && (step === 'collected' ? me.role !== 'staff' : me.role !== 'customer');
  const link = linkFor(order, opened);
  return (
    <div className="order">
      <header className="page-head" data-in><button type="button" className="icon-button" aria-label="Back to orders" onClick={() => go('orders')}><Icon name="back" /></button><div><h1>{order.label}</h1><p className="muted">{order.id} · {nameOf(db, order.customer)}</p></div>
        <div className="row">{canAdvance && <button type="button" className="primary" onClick={once(() => advance(order.id, stage))}>{{ printing: 'Start the press', ready: 'Printed and checked', collected: 'Hand it over' }[step as 'printing' | 'ready' | 'collected']}</button>}<button type="button" onClick={() => setInvoice(now)}><Icon name="file" /> Invoice</button></div></header>
      <div className="order-main">
        {live ? <><Hero order={order} frame={frame} left={left} duration={run.config.duration} start={run.config.start} />
          {me.role === 'customer' && stage === 'live' && left > 0 && <Change order={order} frame={frame} />}
          {me.role !== 'customer' && run.config.provider === 'manual' && <PressDesk order={order} frame={frame} truth={run.truth} />}
          <section className="panel" data-in><h2>What was sent</h2><Attempts frame={frame} /></section>
          <section className="panel" data-in><h2>Evidence</h2><ol className="evidence" role="list">{[...frame.log].reverse().filter((e) => e.source !== 'Tester' || e.note === 'Quarantined').map((e) => <li key={e.id} data-from={e.source}><time>{time(run.config, e.at)}</time><div><b>{{ Requester: 'Customer', Latch: 'Latch', Shop: 'Press', Tester: 'Press desk', Staff: 'Staff' }[e.source]}</b> {e.text}{e.note && e.source !== 'Requester' && <small>{e.note}</small>}</div></li>)}</ol></section></>
          : <><section className="panel track" data-in><ol role="list">{FLOW.map((s) => <li key={s} data-done={FLOW.indexOf(s) <= FLOW.indexOf(stage) || undefined} aria-current={s === stage ? 'step' : undefined}><i aria-hidden="true" />{STAGE_NAMES[s]}</li>)}</ol></section>
            <section className="panel" data-in><h2>History</h2><ol className="evidence" role="list">{[...order.notes].reverse().map((n) => <li key={n.at + n.text}><time>{timeOf(n.at)}</time><div>{n.text}</div></li>)}</ol></section></>}
        {order.customer !== 'walk-in' && <section className="panel" data-in><h2>Messages</h2><Thread id={order.id} /><Composer thread={order.id} hint="Write a message" /></section>}
      </div>
      <aside className="order-side">
        <div className="side-view" data-in><InkField ink={ink} mode="soft" /><Viewer shape={order.product} ink={ink} label={order.label} image={image} /></div>
        <section className="panel facts" data-in><div><span>Quantity</span><b>{order.quantity}</b><small>{productOf(order.product).note}</small></div><div><span>Ink</span><b><Swatch ink={ink} /> {ink}</b></div><div><span>Needed</span><b>{when(order.due, now)}</b></div><div><span>Total</span><b>{money(order.total)}</b><small>{order.paid ? 'Paid (simulated)' : 'Due on collection'}</small></div></section>
        {stage === 'queued' && me.role !== 'staff' && mine.length > 0 && <div data-in className="panel"><Select label="Artwork" value={order.design ?? 'house'} options={[{ value: 'house', label: 'House artwork' }, ...mine.map((d) => ({ value: d.id, label: d.name }))]} onChange={(d) => swapDesign(order.id, d === 'house' ? undefined : d)} /></div>}
        {me.role === 'shop' && <div data-in className="panel"><Select label="Printed by" value={order.staff ?? ''} options={[...(order.staff ? [] : [{ value: '', label: 'Nobody yet' }]), ...team.map((p) => ({ value: p.id, label: p.name, note: `${db.orders.filter((o) => o.staff === p.id && ['queued', 'printing'].includes(stageOf(o, now))).length} open` }))]} onChange={(id) => id && assign(order.id, id, nameOf(db, id))} /></div>}
        <section className="panel qr-card" data-in><Qr text={link} label={`Code for ${order.id}`} /><div><b>{order.id}</b><p className="muted small">Scan to see this order on a phone, as it was when this page opened.</p></div></section>
      </aside>
      {invoice > 0 && <Invoice order={order} now={invoice} onClose={() => setInvoice(0)} />}
    </div>
  );
}

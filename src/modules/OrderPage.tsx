import { useState, useRef } from 'react';
import { dead, time, type Edit, type Envelope } from '../engine/operation.ts';
import { canSee, clockText, nameOf, timeOf, when } from '../shop/access.ts';
import { chance } from '../shop/assist.ts';
import { abilities, readLocally, readMessage } from '../shop/ask.ts';
import { INK_NAMES, money, productOf, STAGE_NAMES } from '../shop/catalog.ts';
import { frameOf, inkNow, runOf, stageOf, type FrameNow } from '../shop/run.ts';
import { send, settleLate } from '../shop/chat.ts';
import { EtaCard } from './EtaCard.tsx';
import { RevisionCard } from './Revision.tsx';
import { ARM, armedLeft, gateOf } from '../shop/plan.ts';
import { HandOver } from './HandOver.tsx';
import { OrderActions } from './OrderActions.tsx';
import { Advisor } from './Advisor.tsx';
import { ContactCard } from './ContactCard.tsx';
import { PrinterStatus } from '../ui/PrinterStatus.tsx';
import { Artwork } from './Artwork.tsx';
import { advance, approve, arm, assign, disarm, change, instruct, nextStep, pressEvent, resend, useNow, type Change as JobChange } from '../shop/store.ts';
import type { Order, Stage } from '../shop/types.ts';
import { Ring } from '../ui/charts.tsx';
import { cue } from '../ui/Sound.tsx';
import { Empty, InkPicker, inkFill, once, Select, Swatch, Toggle } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { InkField } from '../ui/InkField.tsx';
import { Mark } from '../ui/Mark.tsx';
import { useToast } from '../ui/Overlay.tsx';
import { Viewer } from '../ui/Product.tsx';
import { Ping } from '../ui/Ping.tsx';
import { Qr } from '../ui/Qr.tsx';
import { Invoice, linkFor } from './Invoice.tsx';
import { Composer, Thread } from './Messages.tsx';
import { Reading } from './Reading.tsx';
import { useDesk } from './nav.tsx';
import { StageTag } from './Orders.tsx';

type Frame = FrameNow;
const JOB_WORDS = { unknown: 'No reply yet', queued: 'In the press queue', started: 'On the press', cancelled: 'Cancelled for certain', rejected: 'Rejected for certain', conflict: 'Conflicting replies' } as const;

/** The line fills as time passes. Each dot is something that happened. */
export function Timeline({ frame, at, duration, start }: { readonly frame: Frame; readonly at: number; readonly duration: number; readonly start: string }) {
  const marks = [...new Set(frame.log.filter((e) => e.at <= duration).map((e) => Math.round((e.at / duration) * 50) * 2))];
  return <div className="timeline"><div aria-hidden="true"><b style={{ width: `${Math.min(100, (at / duration) * 100)}%` }} />{marks.map((m) => <i key={m} style={{ left: `${m}%` }} />)}</div><p><span>{time({ start }, 0)}</span><span>Changes close {time({ start }, duration)}</span></p></div>;
}
function Hero({ order, frame, left, duration, start }: { readonly order: Order; readonly frame: Frame; readonly left: number; readonly duration: number; readonly start: string }) {
  const now = useNow();
  const odds = chance(order, now);
  return (
    <section className="live-hero" data-in>
      <InkField />
      <div className="pane">
      <div className="live-top"><Mark size={30} state={left > 0 ? 'wait' : 'rest'} flat /><StageTag stage={stageOf(order, now)} /></div>
      <p className="live-clock" role="timer" aria-label={`${left > 0 ? clockText(left) : 'No time'} left for changes`}>{left > 0 ? clockText(left) : 'Closed'}</p>
      {frame.jobs.some((j) => j.state === 'started') && <Ping title="Press has started">This batch can no longer be changed or replaced.</Ping>}
      <h1 aria-live="polite">{frame.decision.reason}</h1>
      <Timeline frame={frame} at={duration - left} duration={duration} start={start} />
      {odds !== undefined && left > 0 && <p className="odds">Going by past orders, {Math.round(odds * 100)}% have started by now. Klərvoians never acts on a guess.</p>}
      </div>
    </section>
  );
}
function Attempts({ frame }: { readonly frame: Frame }) {
  return <ol className="attempts" role="list">{frame.jobs.map((j, i) => <li key={i} data-state={j.state}><span style={inkFill(j.artwork)} /><div><b>{j.artwork}</b><small>{JOB_WORDS[j.state]}{j.cancelAt !== undefined && j.state !== 'cancelled' && (j.refused ? ', cancel refused' : ', cancel requested')}</small></div><em>{i ? 'Replacement' : 'Original'}</em></li>)}</ol>;
}
function Change({ order, frame }: { readonly order: Order; readonly frame: Frame }) {
  const { me } = useDesk();
  const say = useToast();
  const config = order.live!.config;
  const [ink, setInk] = useState(config.alternative);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [read, setRead] = useState<Edit | null>(null);
  const turn = useRef(0);
  const lost = () => say('That was not saved, so nothing changed. This browser is out of space.', 'alert');
  const send = (e: Edit) => { turn.current++; if (!instruct(order.id, e)) { lost(); return; } setText(''); setRead(null); };
  const understand = async () => {
    const words = text.trim();
    // Held before anything is awaited: an older instruction must not order while this is a question.
    const exact = readLocally(words, config, frame.intent);
    if (!instruct(order.id, { text: words, goal: 'clarify' })) { lost(); return; }
    const mine = ++turn.current;
    setBusy(true);
    let reading: Edit = exact;
    try {
      // Known phrases have one exact meaning, so they never need a model.
      if (exact.goal === 'clarify' && me.prefs.ai && (await abilities()).ai) reading = await readMessage(words, config.initial);
    } catch { /* The device reading stands. */ } finally { setBusy(false); }
    // A button pressed meanwhile is the newer word.
    if (mine === turn.current) setRead(reading);
  };
  const job = frame.jobs.at(-1)!;
  const first = frame.jobs.length === 1;
  const asked = job.cancelAt !== undefined && !job.refused && !dead(job);
  const needsYes = frame.decision.action === 'ask' && frame.intent.goal !== 'clarify';
  return (
    <section className="panel change" data-in>
      <h2>Changed your mind?</h2>
      {needsYes && <button type="button" className="primary big" onClick={() => approve(order.id)}><Icon name="check" /> Yes, print {frame.intent.preferred}</button>}
      {asked && <p className="muted">The press was already asked to cancel {job.artwork}. That cannot be taken back.</p>}
      {first && <InkPicker label="Switch to" value={ink} inks={INK_NAMES.filter((i) => i !== config.initial)} onChange={setInk} />}
      <div className="row">{first && <button type="button" className="primary" onClick={() => send({ text: `Switch to ${ink} if safe`, goal: 'switch', artwork: ink, cancel: config.cancel })}>Switch to {ink}</button>}
        {first && <button type="button" onClick={() => send({ text: 'Keep the original', goal: 'keep' })}>Keep {config.initial}</button>}<button type="button" onClick={() => send({ text: 'Stop', goal: 'stop', cancel: config.cancel })}>Stop printing</button></div>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); if (text.trim()) void understand(); }}><input aria-label="Or say it your way" placeholder="Or say it your way" value={text} maxLength={280} readOnly={busy} onChange={(e) => { setText(e.target.value); setRead(null); }} /><button className="icon-button primary" aria-label="Read my message" disabled={busy || !text.trim()}>{busy ? <Mark size={18} state="wait" flat /> : <Icon name="up" />}</button></form>
      <small className="muted">{me.prefs.ai ? 'Your words may go to Google or Mistral to be understood. New orders wait until you answer.' : 'Read on this device. New orders wait until you answer.'}</small>
      {read && <Reading read={read} frame={frame} config={config} onSend={send} onDrop={() => setRead(null)} />}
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
      <h2>You are the press</h2><p className="muted">{job.cancelAt !== undefined && state !== 'started' ? 'Klərvoians asked you to cancel this one.' : `${order.quantity} in ${job.artwork}. What happened?`}</p>
      <div className="press-keys">{moves.map(([status, label]) => <button key={status} type="button" data-status={status} onClick={() => pressEvent(order.id, target, status, drop)}>{label}</button>)}{lost && <button type="button" onClick={() => resend(order.id, target)}><Icon name="reset" /> Send the last reply again</button>}{!moves.length && <p>{lost ? 'You finished this one, but Klərvoians never heard.' : 'This one is settled.'}</p>}</div>
      <Toggle label="Lose the reply" note="It happens on the press, but the message never arrives." on={drop} onChange={setDrop} />
    </section>
  );
}
/** The last seconds before ink. Anyone on the order can still stop it, and so can any message from the customer. */
function Countdown({ order }: { readonly order: Order }) {
  const { me } = useDesk();
  const left = armedLeft(order, useNow());
  if (left === undefined) return null;
  return <div className="countdown" role="timer" aria-label={`The press starts in ${left} seconds`}><Ring left={left} total={ARM}>{left}</Ring><div><b>{order.armed!.by} pressed Start</b><small>Final check. A word from the customer stops it, and so does this button.</small></div><button type="button" className="danger" onClick={() => disarm(order.id, me.name)}>Call it off</button></div>;
}
/** The customer wrote after the press had the job. Only someone who can see the paper can answer this. */
function Late({ order }: { readonly order: Order }) {
  const { db, me } = useDesk();
  const late = order.late;
  if (!late || late.answer) return null;
  const name = nameOf(db, order.customer);
  if (me.role === 'customer') return <section className="panel late" data-in role="status"><Mark size={26} state="wait" /><div><h2>Asking the press</h2><p>Someone is checking whether paper has moved. Nothing new is ordered while they look.</p></div></section>;
  const answer = (moved: boolean) => settleLate(order.id, moved, me.name);
  return <section className="panel late" data-in role="alert"><Icon name="alert" size={26} /><div><h2>{name} wants a change</h2><blockquote>{late.text}</blockquote><p>Look at the press. Has any paper moved?</p><div className="row"><button type="button" onClick={once(() => answer(true))}>Yes, it is running</button><button type="button" className="primary" onClick={once(() => answer(false))}>No, nothing printed yet</button></div><small className="muted">{late.ink ? `If nothing has printed, this same order prints once in ${late.ink}.` : 'If nothing has printed, the job waits until the customer is clear.'}</small></div></section>;
}
/** A job that waits for the press is still one record, so every change here is made to that job. */
function Waiting({ order }: { readonly order: Order }) {
  const { db, me } = useDesk();
  const now = useNow();
  const say = useToast();
  const [ink, setInk] = useState(order.ink);
  const [sure, setSure] = useState(false);
  const gate = gateOf(db, order, now);
  const own = me.id === order.customer;
  const run = (c: JobChange, done: string) => { if (change(order.id, c, me.id)) say(done); else say('Nothing changed. The press may have started, or this browser is out of space.', 'alert'); setSure(false); };
  return (
    <section className="panel change" data-in>
      <Countdown order={order} />
      <div className="gate" data-verdict={gate.verdict}><Icon name={{ start: 'check', pause: 'pause', wait: 'clock' }[gate.verdict] as 'check'} /><div><b>{{ start: 'Clear to print', pause: 'Paused', wait: 'Waiting its turn' }[gate.verdict]}</b><small>{gate.reason}</small></div>
        {order.hold === 'person' || (order.hold && own) ? <button type="button" onClick={() => run({ kind: 'resume' }, 'Resumed')}>{order.hold === 'question' ? `Print it in ${order.ink}` : 'Resume'}</button> : !order.hold && <button type="button" onClick={() => run({ kind: 'pause', why: 'person' }, 'Paused. It will not print until someone resumes it.')}>Pause</button>}</div>
      {own && <><InkPicker label="Ink" value={ink} inks={INK_NAMES} onChange={setInk} />
        <div className="row"><button type="button" className="primary" disabled={ink === order.ink} onClick={() => run({ kind: 'ink', ink }, `It will print once, in ${ink}`)}>{ink === order.ink ? 'Pick another ink' : `Change to ${ink}`}</button><button type="button" className="danger" onClick={once(() => (sure ? run({ kind: 'cancel' }, 'Cancelled before it printed') : setSure(true)))}>{sure ? 'Yes, cancel the order' : 'Cancel the order'}</button></div>
        <small className="muted">The press has not started, so this changes the same order. No second one is sent.</small></>}
    </section>
  );
}
const FLOW: readonly Stage[] = ['queued', 'printing', 'ready', 'collected'];
export function OrderPage() {
  const { db, me, place, go } = useDesk();
  const now = useNow();
  const [invoice, setInvoice] = useState(0);
  const [watching, setWatching] = useState(false);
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
  const team = db.people.filter((p) => p.role === 'staff');
  const canAdvance = step && (step === 'collected' ? me.role === 'shop' : me.role !== 'customer');
  const link = linkFor(order, opened);
  const clear = stage !== 'queued' || gateOf(db, order, now).verdict === 'start';
  const handing = step === 'collected' && me.role === 'shop';
  const stepButton = canAdvance && (handing ? <HandOver order={order} /> : <button type="button" className="primary" disabled={!clear || armedLeft(order, now) !== undefined} onClick={once(() => { if (step === 'printing') { if (arm(order.id, me.name)) setWatching(true); } else { advance(order.id, stage, me.name); if (step === 'ready') cue('done'); } })}>{{ printing: 'Start the press', ready: 'Printed and checked', collected: 'Hand it over' }[step as 'printing' | 'ready' | 'collected']}</button>);
  return (
    <div className="order">
      <header className="page-head" data-in><button type="button" className="icon-button" aria-label="Back to orders" onClick={() => go('orders')}><Icon name="back" /></button><div><h1>{order.label}</h1><p className="muted">{order.id}, {nameOf(db, order.customer)}</p></div>
        <div className="row">{(live ? stage === 'printing' : armedLeft(order, now) !== undefined) && <button type="button" onClick={() => setWatching(true)}><Icon name="press" /> Printer status</button>}{live && !handing && stepButton}<button type="button" onClick={() => setInvoice(now)}><Icon name="file" /> Invoice</button></div></header>
      {watching && <PrinterStatus order={order} now={now} onClose={() => setWatching(false)} onCancel={me.role === 'customer' ? undefined : () => disarm(order.id, me.name)} onChecked={me.role === 'customer' || stage !== 'printing' ? undefined : () => { advance(order.id, 'printing', me.name); cue('done'); }} />}
      <div className="order-main">
        {live && handing && canAdvance && <section className="panel" data-in>{stepButton}</section>}
        <RevisionCard order={order} stage={stage} />
        <EtaCard order={order} now={now} />
        <Advisor order={order} stage={stage} now={now} />
        {live ? <><Hero order={order} frame={frame} left={left} duration={run.config.duration} start={run.config.start} />
          {me.role === 'customer' && stage === 'live' && left > 0 && <Change order={order} frame={frame} />}
          {me.role !== 'customer' && run.config.provider === 'manual' && <PressDesk order={order} frame={frame} truth={run.truth} />}
          <section className="panel" data-in><h2>What was sent</h2><Attempts frame={frame} /></section>
          <section className="panel" data-in><h2>Evidence</h2><ol className="evidence" role="list">{[...frame.log].reverse().filter((e) => e.source !== 'Tester' || e.note === 'Quarantined').map((e) => <li key={e.id} data-from={e.source}><time>{time(run.config, e.at)}</time><div><b>{{ Requester: 'Customer', Klərvoians: 'Klərvoians', Shop: 'Press', Tester: 'Press desk', Staff: 'Staff' }[e.source]}</b> {e.text}{e.note && e.source !== 'Requester' && <small>{e.note}</small>}</div></li>)}</ol></section></>
          : <><Late order={order} />{stage === 'queued' && <Waiting key={order.ink} order={order} />}<section className="panel track" data-in><ol role="list">{FLOW.map((s) => <li key={s} data-done={FLOW.indexOf(s) <= FLOW.indexOf(stage) || undefined} aria-current={s === stage ? 'step' : undefined}><i aria-hidden="true" />{STAGE_NAMES[s]}</li>)}</ol></section>
            <OrderActions order={order} stage={stage} step={stepButton} canReorder={me.role === 'customer'} onAsk={me.id === order.customer && (stage === 'queued' || stage === 'printing' || stage === 'ready') ? (text) => { send(order.id, me.id, text); } : undefined} onReorder={() => go('new', `${order.product}*${order.quantity}`)} onPrinter={() => setWatching(true)} />
            <section className="panel" data-in><h2>History</h2><ol className="evidence" role="list">{[...order.notes].reverse().map((n) => <li key={n.at + n.text}><time>{timeOf(n.at)}</time><div>{n.text}</div></li>)}</ol></section></>}
        {order.customer !== 'walk-in' && <section className="panel" data-in><h2>Messages</h2><Thread id={order.id} /><Composer thread={order.id} hint="Write a message" /></section>}
      </div>
      <aside className="order-side">
        <ContactCard id={order.customer} />
        <div className="side-view" data-in><InkField /><Viewer shape={productOf(order.product).shape} ink={ink} label={order.label} image={image} /></div>
        <section className="panel facts" data-in><div><span>Quantity</span><b>{order.quantity}</b><small>{productOf(order.product).note}</small></div><div><span>Ink</span><b><Swatch ink={ink} /> {ink}</b></div><div><span>Needed</span><b>{when(order.due, now)}</b></div><div><span>Total</span><b>{money(order.total)}</b><small>{order.paid ? 'Paid (simulated)' : 'Due on collection'}</small></div></section>
        <Artwork order={order} stage={stage} />
        {me.role === 'shop' && <div data-in className="panel"><Select label="Printed by" value={order.staff ?? ''} options={[...(order.staff ? [] : [{ value: '', label: 'Nobody yet' }]), ...team.map((p) => ({ value: p.id, label: p.name, note: `${db.orders.filter((o) => o.staff === p.id && ['queued', 'printing'].includes(stageOf(o, now))).length} open` }))]} onChange={(id) => id && assign(order.id, id, nameOf(db, id))} /></div>}
        <section className="panel qr-card" data-in><Qr text={link} label={`Code for ${order.id}`} /><div><b>{order.id}</b><p className="muted small">Scan to see this order on a phone, as it was when this page opened.</p></div></section>
      </aside>
      {invoice > 0 && <Invoice order={order} now={invoice} onClose={() => setInvoice(0)} />}
    </div>
  );
}

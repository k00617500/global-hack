import { useFilter } from '../ui/Filter.tsx';
import { InvoiceAttachment } from './Invoice.tsx';
import { useEffect, useRef, useState } from 'react';
import { replyTime } from '../analytics/kpis.ts';
import type { Edit } from '../engine/operation.ts';
import { dayOf, nameOf, ordersFor, threadsFor, timeOf } from '../shop/access.ts';
import { act, changeable, send, waiting } from '../shop/chat.ts';
import { sendPicture, swapDesign, useNow } from '../shop/store.ts';
import { PictureButton } from '../ui/Upload.tsx';
import { Bars, Figure, Kpi, Kpis } from '../ui/charts.tsx';
import { Empty } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { Sheet, useToast } from '../ui/Overlay.tsx';
import { Mark } from '../ui/Mark.tsx';
import { ROLE_NAMES, useDesk } from './nav.tsx';
import { Reading, SAY } from './Reading.tsx';
import { Face } from './Shell.tsx';

export function Composer({ thread, hint }: { readonly thread: string; readonly hint: string }) {
  const { me } = useDesk();
  useNow(); // The order can close while the thread is open.
  const toast = useToast();
  const [text, setText] = useState('');
  const [heard, setHeard] = useState<{ readonly thread: string; readonly read: Edit } | null>(null);
  // Looked up on every render, so the question never outlives the order it is about.
  const live = changeable(thread, me.id);
  const still = waiting(thread, me.id);
  const read = heard?.thread === thread ? heard.read : undefined;
  const confirm = (edit: Edit) => { if (!act(thread, me.id, edit)) toast('Nothing changed. The press may have started, or this browser is out of space.', 'alert'); setHeard(null); };
  return <>
    {read && live && <Reading read={read} frame={live.frame} config={live.config} onSend={confirm} onDrop={() => setHeard(null)} />}
    {read && still && <div className="reading" role="status"><p>Klərvoians read that as</p><b>{SAY[read.goal ?? 'clarify']!(read.artwork ?? '')}</b><small>The job is paused until you answer. It stays one order either way.</small>
      <div className="row"><button type="button" className="primary" onClick={() => confirm(read)}>That’s right</button><button type="button" onClick={() => confirm({ text: 'Keep it as it was', goal: 'keep' })}>No, keep {still.ink}</button></div></div>}
    {(live || still) && !read && <small className="muted">Klərvoians acts on “switch to navy”, “keep the original” and “stop”. Anything looser, it asks you first.</small>}
    <form className="composer" onSubmit={(e) => { e.preventDefault(); const next = send(thread, me.id, text); setHeard(next ? { thread, read: next } : null); setText(''); }}><PictureButton onPicture={(p) => { try { sendPicture(thread, me.id, p); } catch (e) { toast(e instanceof Error ? e.message : 'That picture could not be sent.', 'alert'); } }} /><input aria-label={hint} placeholder={hint} value={text} maxLength={280} onChange={(e) => setText(e.target.value)} /><button className="primary icon-button" aria-label="Send" disabled={!text.trim()}><Icon name="up" /></button></form>
  </>;
}
export function Thread({ id }: { readonly id: string }) {
  const { db, me } = useDesk();
  const end = useRef<HTMLOListElement>(null);
  const list = db.messages.filter((m) => m.thread === id);
  const toast = useToast();
  // In a thread, only the customer is offered the choice, and only while the job still waits.
  const order = db.orders.find((o) => o.id === id && o.stage === 'queued' && o.customer === me.id);
  useEffect(() => { end.current?.scrollTo({ top: end.current.scrollHeight }); }, [list.length, id]);
  return (
    <ol className="thread" role="log" ref={end} aria-label="Messages">
      {list.map((m, i) => {
        const before = list[i - 1];
        const day = !before || dayOf(before.at) !== dayOf(m.at);
        // A run of messages from one person within five minutes carries one name.
        const joined = !day && before?.from === m.from && m.at - before.at < 300_000;
        const person = db.people.find((p) => p.id === m.from);
        return <li key={m.id} data-mine={m.from === me.id || undefined} data-latch={m.from === 'latch' || undefined} data-joined={joined || undefined}>
          {day && <span className="thread-day">{dayOf(m.at)}</span>}
          <div className="said">{m.from === 'latch' ? <span className="face latch-face" aria-hidden="true"><Mark size={17} /></span> : <Face person={person ?? { name: nameOf(db, m.from), tint: 8 }} size={32} />}
            <div><header><b>{nameOf(db, m.from)}</b><span>{m.from === 'latch' ? 'Order agent' : person ? ROLE_NAMES[person.role] : 'Customer'}</span><time>{timeOf(m.at)}</time></header><p>{m.text}</p>{m.image && <Sent id={m.image} />}{m.invoice && <InvoiceAttachment id={m.invoice} />}
            {order && m.image && order.design !== m.image && db.designs.some((d) => d.id === m.image) && <button type="button" className="quiet" onClick={() => toast(swapDesign(order.id, m.image) ? 'This picture will be printed' : 'The artwork could not be changed.')}>Print this picture</button>}</div></div></li>;
      })}
      {!list.length && <li className="muted">No messages yet.</li>}
    </ol>
  );
}
function Sent({ id }: { readonly id: string }) {
  const { db } = useDesk();
  const [open, setOpen] = useState(false);
  const picture = db.designs.find((d) => d.id === id);
  if (!picture) return <small className="muted">That picture is no longer kept.</small>;
  return <><button type="button" className="sent-picture" onClick={() => setOpen(true)}><img src={picture.image} alt={picture.name} /></button>
    {open && <Sheet icon="image" title={picture.name} onClose={() => setOpen(false)} wide><img className="artwork-full" src={picture.image} alt={picture.name} /></Sheet>}</>;
}
const span = (m: number | undefined) => (m === undefined ? 'None yet' : m < 1 ? 'Under 1 min' : m < 90 ? `${Math.round(m)} min` : `${Math.round(m / 60)} h`);
export function Messages() {
  const { db, me, place, go } = useDesk();
  const last = (t: string) => db.messages.findLast((m) => m.thread === t);
  const threads = [...threadsFor(db, me)].sort((a, b) => (last(b)?.at ?? 0) - (last(a)?.at ?? 0));
  const open = place.arg && threads.includes(place.arg) ? place.arg : undefined;
  const shown = open ?? threads[0];
  const title = (t: string) => (t === 'floor' ? 'Shop floor' : db.orders.find((o) => o.id === t)?.label ?? t);
  const { bar, matches } = useFilter(me.id, 'messages');
  const listed = threads.filter((t) => matches(`${t} ${title(t)} ${last(t)?.text ?? ''}`));
  if (!shown) return <Empty icon="chat" title="Messages appear with your first order" />;
  const mine = db.messages.filter((m) => threads.includes(m.thread));
  const times = replyTime(mine, db.orders);
  const held = ordersFor(db, me).filter((o) => o.hold === 'question').length;
  const busy = threads.map((t) => ({ name: title(t), value: mine.filter((m) => m.thread === t).length })).filter((t) => t.value).sort((a, b) => b.value - a.value).slice(0, 6);
  return (
    <>
      <header className="page-head" data-in><h1>Messages</h1></header>
      <Kpis>
        <Kpi name="Conversations" value={String(threads.filter((t) => last(t)).length)} note={`${mine.length} messages`} />
        <Kpi name="A person answers in" value={span(times.people)} note="The middle wait" />
        <Kpi name="Klərvoians answers in" value={span(times.latch)} note={`${times.byLatch} of ${times.answered} answers came from Klərvoians`} />
        <Kpi name="Waiting for a yes or no" value={String(held)} note={held ? 'Those jobs are paused' : 'No open questions'} tone={held ? 'bad' : undefined} />
      </Kpis>
      <div className="talk" data-open={open ? true : undefined}>
        <div className="stack talk-list-side"><section className="panel talk-list" data-in aria-label="Conversations">{bar}{!listed.length && <p className="muted small">Nothing matches.</p>}<ul role="list">{listed.map((t) => <li key={t}><button type="button" aria-current={t === shown || undefined} onClick={() => go('messages', t)}><b>{title(t)}</b><small>{last(t) ? `${nameOf(db, last(t)!.from)}: ${last(t)!.text}` : 'No messages yet'}</small>{t !== 'floor' && <small>{t}</small>}</button></li>)}</ul></section>
          {busy.length > 1 && <div data-in><Figure title="Messages by conversation" head={['Conversation', 'Messages']} rows={busy.map((b) => ({ name: b.name, cells: [String(b.value)] }))}><Bars rows={busy} format={String} /></Figure></div>}</div>
        <section className="talk-main panel" data-in><header><button type="button" className="icon-button only-small" aria-label="All messages" onClick={() => go('messages')}><Icon name="back" /></button><h2>{title(shown)}</h2>{shown !== 'floor' && <button type="button" className="quiet" onClick={() => go('order', shown)}>Open order</button>}</header>
          <Thread id={shown} /><Composer key={shown} thread={shown} hint={shown === 'floor' ? 'Tell the team' : 'Write a message'} /></section>
      </div>
    </>
  );
}

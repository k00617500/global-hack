import { useEffect, useRef, useState } from 'react';
import { nameOf, threadsFor, timeOf } from '../shop/access.ts';
import { act, changeable, send } from '../shop/chat.ts';
import { useNow } from '../shop/store.ts';
import type { Edit } from '../engine/operation.ts';
import { Empty } from '../ui/fields.tsx';
import { useToast } from '../ui/Overlay.tsx';
import { Reading } from './Reading.tsx';
import { Icon } from '../ui/Icon.tsx';
import { useDesk } from './nav.tsx';
import { Face } from './Shell.tsx';

export function Composer({ thread, hint }: { readonly thread: string; readonly hint: string }) {
  const { me } = useDesk();
  useNow(); // The order can close while the thread is open.
  const toast = useToast();
  const [text, setText] = useState('');
  const [heard, setHeard] = useState<{ readonly thread: string; readonly read: Edit } | null>(null);
  // Looked up on every render, so the question never outlives the order it is about.
  const live = heard?.thread === thread ? changeable(thread, me.id) : undefined;
  const confirm = (edit: Edit) => { if (!act(thread, me.id, edit)) toast('Nothing changed. Changes may have closed, or this browser is out of space.', 'alert'); setHeard(null); };
  return <>
    {heard && live && <Reading read={heard.read} frame={live.frame} config={live.config} onSend={confirm} onDrop={() => setHeard(null)} />}
    {changeable(thread, me.id) && <small className="muted">Latch acts on “switch to navy”, “keep the original” and “stop”. Anything looser, it asks you first.</small>}
    <form className="composer" onSubmit={(e) => { e.preventDefault(); const read = send(thread, me.id, text); setHeard(read ? { thread, read } : null); setText(''); }}><input aria-label={hint} placeholder={hint} value={text} maxLength={280} onChange={(e) => setText(e.target.value)} /><button className="primary icon-button" aria-label="Send" disabled={!text.trim()}><Icon name="up" /></button></form>
  </>;
}
export function Thread({ id }: { readonly id: string }) {
  const { db, me } = useDesk();
  const end = useRef<HTMLOListElement>(null);
  const list = db.messages.filter((m) => m.thread === id);
  useEffect(() => { end.current?.scrollTo({ top: end.current.scrollHeight }); }, [list.length, id]);
  return (
    <ol className="thread" role="log" ref={end} aria-label="Messages">
      {list.map((m) => <li key={m.id} data-mine={m.from === me.id || undefined}><Face person={db.people.find((p) => p.id === m.from) ?? { name: nameOf(db, m.from), tint: 10 }} size={28} /><div><p>{m.text}</p><small>{m.from === me.id ? 'You' : nameOf(db, m.from)}, {timeOf(m.at)}</small></div></li>)}
      {!list.length && <li className="muted quiet-line">No messages yet.</li>}
    </ol>
  );
}
export function Messages() {
  const { db, me, place, go } = useDesk();
  const last = (t: string) => db.messages.findLast((m) => m.thread === t);
  const threads = [...threadsFor(db, me)].sort((a, b) => (last(b)?.at ?? 0) - (last(a)?.at ?? 0));
  const open = place.arg && threads.includes(place.arg) ? place.arg : undefined;
  const shown = open ?? threads[0];
  const title = (t: string) => (t === 'floor' ? 'Shop floor' : db.orders.find((o) => o.id === t)?.label ?? t);
  if (!shown) return <Empty icon="chat" title="Messages appear with your first order" />;
  return (
    <div className="talk" data-open={open ? true : undefined}>
      <section className="talk-list" data-in><h1>Messages</h1><ul role="list">{threads.map((t) => <li key={t}><button type="button" aria-current={t === shown || undefined} onClick={() => go('messages', t)}><b>{title(t)}</b><small>{last(t)?.text ?? 'No messages yet'}</small></button></li>)}</ul></section>
      <section className="talk-main panel" data-in><header><button type="button" className="icon-button only-small" aria-label="All messages" onClick={() => go('messages')}><Icon name="back" /></button><h2>{title(shown)}</h2>{shown !== 'floor' && <button type="button" className="quiet" onClick={() => go('order', shown)}>Open order</button>}</header>
        <Thread id={shown} /><Composer thread={shown} hint={shown === 'floor' ? 'Tell the team' : 'Write a message'} /></section>
    </div>
  );
}

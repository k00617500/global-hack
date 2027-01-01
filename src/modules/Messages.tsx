import { useEffect, useRef, useState } from 'react';
import { nameOf, threadsFor, timeOf } from '../shop/access.ts';
import { say as post } from '../shop/store.ts';
import { Empty } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { useDesk } from './nav.tsx';
import { Face } from './Shell.tsx';

export function Composer({ thread, hint }: { readonly thread: string; readonly hint: string }) {
  const { me } = useDesk();
  const [text, setText] = useState('');
  return <form className="composer" onSubmit={(e) => { e.preventDefault(); post(thread, me.id, text); setText(''); }}><input aria-label={hint} placeholder={hint} value={text} maxLength={500} onChange={(e) => setText(e.target.value)} /><button className="primary icon-button" aria-label="Send" disabled={!text.trim()}><Icon name="up" /></button></form>;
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

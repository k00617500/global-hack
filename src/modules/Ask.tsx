import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { alertsFor } from '../shop/plan.ts';
import { abilities, askModel, readImage } from '../shop/ask.ts';
import { facts, fallback, lookup, starters, type Reply } from '../shop/assist.ts';
import { useNow } from '../shop/store.ts';
import { Icon } from '../ui/Icon.tsx';
import { InkField } from '../ui/InkField.tsx';
import { Mark } from '../ui/Mark.tsx';
import { useDesk } from './nav.tsx';

interface Turn { readonly id: number; readonly ask: string; readonly reply?: Reply & { readonly why?: string } }
let serial = 0;
// Kept per person for this visit only. It lives outside the page so an answer still lands after moving away.
const talks = new Map<string, readonly Turn[]>();
const NONE: readonly Turn[] = [];
const fans = new Set<() => void>();
const listen = (f: () => void) => { fans.add(f); return () => { fans.delete(f); }; };
const update = (id: string, change: (t: readonly Turn[]) => readonly Turn[]) => { talks.set(id, change(talks.get(id) ?? NONE)); fans.forEach((f) => f()); };

// A question typed in the app is asked at once. One that only came in a link waits for the person to send it.
let typed = '';
export function LatchBar() {
  const { go, me } = useDesk();
  const [text, setText] = useState('');
  const ask = (q: string) => { typed = q.trim().slice(0, 400); if (typed) go('latch', typed); };
  return (
    <section className="latch-bar" data-in>
      <InkField mode="pixel" ink="Teal" /><Mark size={30} />
      <form className="composer" onSubmit={(e) => { e.preventDefault(); ask(text); }}><input aria-label="Ask Latch" placeholder="Ask Latch anything about your orders" value={text} maxLength={400} onChange={(e) => setText(e.target.value)} /><button className="primary icon-button" aria-label="Ask" disabled={!text.trim()}><Icon name="up" /></button></form>
      <div className="chips">{starters(me).slice(0, 3).map((s) => <button key={s} type="button" onClick={() => ask(s)}>{s}</button>)}</div>
    </section>
  );
}
export function Ask() {
  const { db, me, go, place } = useDesk();
  const now = useNow();
  const turns = useSyncExternalStore(listen, () => talks.get(me.id) ?? NONE);
  const setTurns = (change: (t: readonly Turn[]) => readonly Turn[]) => update(me.id, change);
  const [text, setText] = useState('');
  const [can, setCan] = useState({ ai: false, ocr: false });
  const list = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const asked = useRef('');
  const waiting = turns.some((t) => !t.reply);
  useEffect(() => { void abilities().then(setCan); }, []);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }); }, [turns]);
  const ask = async (question: string) => {
    const q = question.trim().slice(0, 400);
    if (!q || waiting) return;
    const id = ++serial;
    setTurns((t) => [...t.slice(-30), { id, ask: q }]);
    setText('');
    const finish = (reply: Turn['reply']) => setTurns((t) => t.map((x) => (x.id === id && reply ? { ...x, reply } : x)));
    const at = Date.now();
    const exact = lookup(q, db, me, at);
    if (exact) { window.setTimeout(() => finish(exact), 260); return; }
    if (!me.prefs.ai || !(await abilities()).ai) { finish(fallback(db, me, at)); return; }
    try {
      const r = await askModel(q, facts(db, me, at));
      finish({ text: r.text, from: r.model, why: r.why, steps: [] });
    } catch (e) { const f = fallback(db, me, at); finish({ ...f, text: `${e instanceof Error ? e.message : 'Latch could not reach a model.'} ${f.text}` }); }
  };
  useEffect(() => {
    if (!place.arg || asked.current === place.arg) return;
    asked.current = place.arg;
    const q = place.arg;
    go('latch');
    if (q === typed && !waiting) void ask(q); else setText(q.slice(0, 400));
    typed = '';
  // The question in the address is asked once, then removed from it.
  }, [place.arg]);
  const scan = async (f: File | undefined) => {
    if (!f) return;
    setText('Reading the image');
    try { setText((await readImage(f)).slice(0, 400)); } catch (e) { setText(''); setTurns((t) => [...t, { id: ++serial, ask: f.name, reply: { text: e instanceof Error ? e.message : 'That image could not be read.', from: 'This computer', steps: [] } }]); }
  };
  const alerts = alertsFor(db, me, now).slice(0, 3);
  return (
    <div className="ask">
      <InkField mode="pixel" ink="Teal" />
      <div className="ask-body">
        <div className="ask-list" ref={list} role="log" aria-label="Conversation with Latch">
          {!turns.length && <div className="ask-hello" data-in><Mark size={84} state="intro" /><h1>What do you need, {me.name.split(' ')[0]}?</h1>{alerts.length > 0 && <ul role="list">{alerts.map((a) => <li key={a.id}><button type="button" onClick={() => (a.order ? go('order', a.order) : go('stock'))}><Icon name={a.hot ? 'alert' : 'clock'} size={16} />{a.text}</button></li>)}</ul>}</div>}
          {turns.map((t) => <div className="turn" key={t.id}><p className="asked">{t.ask}</p>{t.reply ? <div className="reply"><Mark size={22} /><div><p>{t.reply.text}</p>{t.reply.steps.length > 0 && <div className="row">{t.reply.steps.map((s) => <button key={s.label} type="button" onClick={() => go(s.view, s.arg)}>{s.label} <Icon name="arrow" size={15} /></button>)}</div>}<small title={t.reply.why}>{t.reply.from === 'Your records' || t.reply.from === 'This computer' ? t.reply.from : `${t.reply.from}. It can be wrong, and it cannot change an order.`}</small></div></div> : <div className="reply"><Mark size={22} state="wait" /><p className="muted">Looking</p></div>}</div>)}
        </div>
        <div className="chips">{starters(me).map((s) => <button key={s} type="button" disabled={waiting} onClick={() => void ask(s)}>{s}</button>)}</div>
        <form className="composer big" onSubmit={(e: FormEvent) => { e.preventDefault(); void ask(text); }}>
          {can.ocr && <><button type="button" className="icon-button" aria-label="Read text from a photo" onClick={() => file.current?.click()}><Icon name="art" /></button><input ref={file} type="file" hidden accept="image/png,image/jpeg" onChange={(e) => { void scan(e.target.files?.[0]); e.target.value = ''; }} /></>}
          <input aria-label="Ask Latch" placeholder="Ask Latch" value={text} maxLength={400} onChange={(e) => setText(e.target.value)} autoFocus /><button className="primary icon-button" aria-label="Ask" disabled={waiting || !text.trim()}><Icon name="up" /></button></form>
        <p className="ask-note">{can.ai && me.prefs.ai ? 'Exact lookups stay on this device. Other questions go to Mistral with your order facts and job titles, not people’s names.' : 'Answers come from this device only.'}</p>
      </div>
    </div>
  );
}

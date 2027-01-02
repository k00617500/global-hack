import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Fixture } from '../engine/operation.ts';
import { converse } from '../shop/agent.ts';
import { basicOf, INK_NAMES, PRODUCTS, usual } from '../shop/catalog.ts';
import { beforeLine, type Told } from '../shop/guide.ts';
import { retrieve } from '../shop/knowledge.ts';
import { inkSaid, pressSaid, productSaid, secondsSaid } from '../shop/reply.ts';
import { ASKING_ABOUT } from '../shop/revise.ts';
import { finishingOnly, meaning, readRevision, type Custom } from '../shop/scenario.ts';
import { Swatch } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { Mark } from '../ui/Mark.tsx';
import { useToast } from '../ui/Overlay.tsx';

const REVISIONS = ['Navy instead', 'Make it size A3', 'Change it to landscape', 'Use my new design', 'Tote bags instead', 'Add matte lamination', 'Please cancel it', 'Can it look nicer?'];
const TIMES = [5, 18, 40, 75];
const KEYS = ['product', 'ink', 'revision', 'at', 'press'] as const;
const STEPS = KEYS.length;

type Outcome = { readonly value: Fixture; readonly label: string; readonly note: string };
type Answers = { readonly product: string; readonly ink: string; readonly revision: string; readonly at: number; readonly press: Fixture; readonly quantity?: number };
type Line = { readonly mine: boolean; readonly text: string; readonly used?: readonly string[] };
/** One moment of the chat. Undo and redo move between these. */
type Moment = { readonly log: readonly Line[]; readonly a: Answers; readonly filled: readonly number[] };

const START: Moment = { log: [{ mine: false, text: 'What did you order? Tell me in your own words.' }], a: { product: 'tee', ink: 'Teal', revision: REVISIONS[0]!, at: 18, press: 'queued' }, filled: [] };
const stepOf = (m: Moment) => { const at = KEYS.findIndex((_, i) => !m.filled.includes(i)); return at < 0 ? STEPS : at; };
const countOf = (a: Answers) => a.quantity ?? usual(basicOf(a.product));
function question(step: number, a: Answers): string {
  const item = basicOf(a.product);
  return [
    'What did you order? Tell me in your own words.',
    `${countOf(a)} ${item.name.toLowerCase()} pieces. Which ink?`,
    'It is with the press now. Send me your last-minute change.',
    'How many seconds after the order did you send it?',
    'Last one. What does the press do with it?',
  ][step] ?? 'That is everything. Shall I run it?';
}

/** A visitor's own case, told as a chat: the order, the late revision, and what the press does with it. */
export function Builder({ outcomes, onRun }: { readonly outcomes: readonly Outcome[]; readonly onRun: (c: Custom) => void }) {
  const [history, setHistory] = useState<{ readonly moments: readonly Moment[]; readonly at: number }>({ moments: [START], at: 0 });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [hex, setHex] = useState('#13cdb4');
  const toast = useToast();
  const log = useRef<HTMLDivElement>(null);
  /** Moves on whenever the chat does, so that a late answer from the model is dropped. */
  const turn = useRef(0);
  const now = history.moments[history.at]!;
  const step = stepOf(now);
  const { a } = now;
  const chosen = basicOf(a.product);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [history, busy]);

  const go = (moments: readonly Moment[], at: number) => { turn.current++; setBusy(false); setHistory({ moments, at }); };
  const push = (next: Moment) => go([...history.moments.slice(0, history.at + 1), next], history.at + 1);
  const pressName = (value: string) => outcomes.find((o) => o.value === value)?.label ?? value;
  /** The next moment: what was said, what it filled in, the reply, and the next question if the chat moved on. */
  const moved = (from: Moment, said: string, told: Told, reply?: string, used?: readonly string[]): Moment => {
    const next = { ...from.a, ...told, press: (told.press as Fixture | undefined) ?? from.a.press };
    const filled = [...new Set([...from.filled, ...KEYS.flatMap((k, i) => (told[k] === undefined ? [] : [i]))])];
    const after: Moment = { log: from.log, a: next, filled };
    const lines: Line[] = [{ mine: true, text: said }];
    if (reply) lines.push({ mine: false, text: reply, ...(used?.length ? { used } : {}) });
    // How the shop reads the change is worked out here, never by the model.
    // Said once, not again each time the model repeats the change it already read.
    if (told.revision !== undefined && (next.revision !== from.a.revision || !from.filled.includes(2))) lines.push({ mine: false, text: finishingOnly(next.revision) ? 'I read that as finishing work. Printing carries on and it is added after the press, so nothing is reprinted.' : `I read that as ${meaning(readRevision(next.revision, next.ink, next.product, countOf(next)))}.` });
    if (stepOf(after) !== stepOf(from)) lines.push({ mine: false, text: question(stepOf(after), next) });
    return { ...after, log: [...from.log, ...lines] };
  };
  const tap = (said: string, told: Told) => push(moved(now, said, told));
  /** What the device can read on its own, for when no model answers. */
  const own = (said: string): Told | undefined => {
    const value = [productSaid(said), inkSaid(said), said.slice(0, 200), secondsSaid(said), pressSaid(said, outcomes)][step];
    return value === undefined ? undefined : { [KEYS[step]!]: value };
  };
  const send = async (e: FormEvent) => {
    e.preventDefault();
    const said = text.trim();
    if (!said || busy) return;
    setText('');
    setBusy(true);
    const mine = ++turn.current;
    const facts = [
      `Step now: ${KEYS[step] ?? 'ready to run'}.`,
      ...now.filled.map((i) => `Already given ${KEYS[i]}: ${i === 0 ? chosen.name : a[KEYS[i]!]}`),
      `Quantity: ${countOf(a)}.`,
      `Inks: ${INK_NAMES.join(', ')}, or any #rrggbb.`,
      `Press ids: ${outcomes.map((o) => `${o.value} = ${o.label}`).join('; ')}.`,
      `Last thing asked: ${question(step, a)}`,
    ].join('\n');
    let trouble = 'The AI did not answer.';
    const presses = Object.fromEntries(outcomes.map((o) => [o.value, o.label]));
    const read = await converse(said, facts, { ...a, quantity: countOf(a) }, presses).catch((e: unknown) => { if (e instanceof Error) trouble = e.message; return undefined; });
    if (turn.current !== mine) return;
    if (read) return push(moved(now, said, read.told, read.reply, read.used));
    // With no model, a question is still answered from the same notes.
    // "Can you make it navy?" is a request, not a question, so it is still filled in.
    const asking = ASKING_ABOUT.test(said.toLowerCase()) || (/\?\s*$/.test(said) && !/^\s*(can|could|may) (you|i|we)\b/i.test(said));
    const note = asking ? retrieve(said, 1)[0] : undefined;
    if (note) return push({ ...now, log: [...now.log, { mine: true, text: said }, { mine: false, text: `${trouble} From the shop's notes: ${note.text}`, used: [note.title] }] });
    const told = step < STEPS ? own(said) : undefined;
    push(told ? moved(now, said, told) : { ...now, log: [...now.log, { mine: true, text: said }, { mine: false, text: `${trouble} I could not read that on this device either. Pick one below, or try other words.` }] });
  };
  /** Takes a sent message back into the box, as it was before it was sent. */
  const edit = (i: number) => {
    setText(now.log[i]!.text);
    go(history.moments, beforeLine(history.moments.map((m) => m.log.length), history.at, i));
  };
  const copy = (said: string) => { Promise.resolve().then(() => navigator.clipboard.writeText(said)).then(() => toast('Copied'), () => toast('This browser did not allow copying.', 'alert')); };
  const run = () => {
    onRun({ product: chosen.name.endsWith('s') ? chosen.name : `${chosen.name}${chosen.name.endsWith('x') ? 'es' : 's'}`, quantity: countOf(a), ink: a.ink, revision: a.revision, at: a.at, press: a.press });
    push({ ...now, log: [...now.log, { mine: false, text: 'It is playing below. Tell me what to change and run it again.' }] });
  };

  const quick: readonly ReactNode[] = [
    PRODUCTS.map((p) => <button key={p.id} type="button" onClick={() => tap(p.name, { product: p.id })}>{p.name}</button>),
    <>
      <label className="ink-any">Any colour <input type="color" value={hex} aria-label="Pick any colour" onChange={(e) => setHex(e.target.value)} /></label>
      <button type="button" className="ink-reply" onClick={() => tap(hex, { ink: hex })}><Swatch ink={hex} /> Use {hex}</button>
      {INK_NAMES.map((i) => <button key={i} type="button" className="ink-reply" onClick={() => tap(i, { ink: i })}><Swatch ink={i} /> {i}</button>)}
    </>,
    REVISIONS.map((r) => <button key={r} type="button" onClick={() => tap(r, { revision: r })}>{r}</button>),
    TIMES.map((t) => <button key={t} type="button" onClick={() => tap(`${t} seconds`, { at: t })}>{t} seconds</button>),
    outcomes.map((o) => <button key={o.value} type="button" title={o.note} onClick={() => tap(pressName(o.value), { press: o.value })}>{o.label}</button>),
  ];

  return (
    <section className="builder" aria-label="Build your own scenario">
      <div className="builder-log" ref={log} role="log" aria-live="polite">
        {now.log.map((line, i) => line.mine
          ? <div key={i} className="turn" data-mine><button type="button" className="turn-tool" aria-label="Edit message" title="Edit" onClick={() => edit(i)}><Icon name="edit" size={14} /></button><button type="button" className="turn-tool" aria-label="Copy message" title="Copy" onClick={() => copy(line.text)}><Icon name="copy" size={14} /></button><p className="bubble">{line.text}</p></div>
          : <div key={i} className="turn"><Mark size={26} /><p className="bubble">{line.text}{line.used && <small className="muted">Looked up: {line.used.join(', ')}</small>}</p><button type="button" className="turn-tool" aria-label="Copy message" title="Copy" onClick={() => copy(line.text)}><Icon name="copy" size={14} /></button></div>)}
        {busy && <div className="turn"><Mark size={26} /><p className="bubble muted">Thinking…</p></div>}
      </div>
      <div className="builder-tools">
        <button type="button" disabled={history.at === 0} onClick={() => go(history.moments, history.at - 1)}>Undo</button>
        <button type="button" disabled={history.at === history.moments.length - 1} onClick={() => go(history.moments, history.at + 1)}>Redo</button>
        <button type="button" onClick={() => copy(now.log.map((l) => `${l.mine ? 'You' : 'Klərvoians'}: ${l.text}`).join('\n'))}>Copy chat</button>
      </div>
      <div className="chips" inert={busy}>
        {step < STEPS ? quick[step] : <>
          <button type="button" className="primary" onClick={run}><Icon name="play" /> Run my scenario</button>
          <button type="button" onClick={() => push(START)}>Start over</button>
        </>}
      </div>
      <form className="builder-say" onSubmit={send}>
        <input value={text} maxLength={400} aria-label="Message" placeholder="Ask or tell me anything, like: 50 navy mugs, make them teal" autoComplete="off" onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="primary" disabled={!text.trim() || busy}>Send</button>
      </form>
      <p className="muted small">What you type here is sent to Google Gemini or Mistral to be understood, and to Gemini to be read aloud, so leave out personal details.</p>
    </section>
  );
}

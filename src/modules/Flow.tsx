import { useEffect, useState } from 'react';
import { Segments } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { still } from '../ui/Mark.tsx';
import { cue } from '../ui/Sound.tsx';

/** The whole process on one page. Lanes say who acts. A diamond is a question with more than one way out. */
const STEPS = {
  order: { col: 0, lane: 0, kind: 'task', name: 'Places the order', more: 'The customer picks the product, the ink and a second choice, and says whether Klərvoians may cancel.' },
  check: { col: 1, lane: 1, kind: 'task', name: 'Checks and reserves', more: 'Stock and artwork are checked. The order gets one print slot, and nothing else can take it.' },
  print: { col: 2, lane: 2, kind: 'task', name: 'Clicks Print', more: 'A ten second countdown starts. Anyone can call it off, and a message from the customer stops it by itself.' },
  ask: { col: 3, lane: 0, kind: 'event', name: 'Asks for navy', more: 'The customer writes in the order’s chat, in their own words and language.' },
  read: { col: 3, lane: 1, kind: 'task', name: 'Reads the message', more: 'Plain rules go first. A small trained reader looks at what the rules do not recognise. It can only raise a question.' },
  clear: { col: 4, lane: 1, kind: 'gate', name: 'Clear?', more: 'If the words could mean two things, nothing changes and the customer is asked.' },
  clarify: { col: 4, lane: 0, kind: 'task', name: 'Answers a question', more: 'The job is on hold while Klərvoians waits. Only the person who asked, or the owner, can lift it.' },
  tell: { col: 5, lane: 2, kind: 'task', name: 'Is told at once', more: 'The press operator gets a sound and a notice, and answers one question: has any paper moved?' },
  started: { col: 5, lane: 1, kind: 'gate', name: 'Started?', more: 'Decided by the newest thing the press said by its own clock, never by which message arrived last.' },
  cancel: { col: 6, lane: 1, kind: 'task', name: 'Cancels the first', more: 'Only if there is time for the cancel to become final and for one new order to be accepted.' },
  final: { col: 6, lane: 2, kind: 'task', name: 'Gives a final answer', more: '“Received” is not an answer. Only “cancelled” or “rejected” is.' },
  proof: { col: 7, lane: 1, kind: 'gate', name: 'Dead for sure?', more: 'An empty index, a received cancel or silence proves nothing. Without proof the slot stays taken.' },
  navy: { col: 8, lane: 1, kind: 'task', name: 'Sends one navy batch', more: 'The slot is free, so one new order goes out. Never two.' },
  keep: { col: 8, lane: 0, kind: 'event', name: 'Keeps red, told why', more: 'The customer hears that red is or may be printing, and that no second batch was ordered.' },
  batch: { col: 9, lane: 2, kind: 'event', name: 'One batch prints', more: 'Every way through this map ends here, with one batch at most.' },
} as const;
type Step = keyof typeof STEPS;
const LANES = ['Customer', 'Klərvoians', 'Press'] as const;
const PATHS = {
  late: { name: 'Just after Print', path: ['order', 'check', 'print', 'ask', 'read', 'clear', 'tell', 'started', 'cancel', 'final', 'proof', 'navy', 'batch'] },
  early: { name: 'Before Print', path: ['order', 'check', 'ask', 'read', 'clear', 'started', 'navy', 'batch'] },
  printing: { name: 'Already printing', path: ['order', 'check', 'print', 'ask', 'read', 'clear', 'tell', 'started', 'keep', 'batch'] },
  silent: { name: 'Press stays silent', path: ['order', 'check', 'print', 'ask', 'read', 'clear', 'tell', 'started', 'cancel', 'proof', 'keep', 'batch'] },
  unclear: { name: 'Unclear words', path: ['order', 'check', 'print', 'ask', 'read', 'clear', 'clarify', 'clear', 'tell', 'started', 'cancel', 'final', 'proof', 'navy', 'batch'] },
} as const satisfies Record<string, { readonly name: string; readonly path: readonly Step[] }>;
type Case = keyof typeof PATHS;
const W = 118;
const H = 128;
const px = (s: Step) => 110 + STEPS[s].col * W;
const py = (s: Step) => 66 + STEPS[s].lane * H;
const half = (s: Step) => (STEPS[s].kind === 'gate' ? [34, 34] : [50, 27]) as [number, number];
const ACROSS = new Set(['final>proof', 'navy>batch', 'keep>batch']);
function wire(a: Step, b: Step): string {
  const [x1, y1, x2, y2] = [px(a), py(a), px(b), py(b)];
  const [aw, ah] = half(a);
  const [bw, bh] = half(b);
  if (x1 === x2) return `M${x1} ${y1 + Math.sign(y2 - y1) * ah}V${y2 - Math.sign(y2 - y1) * (bh + 5)}`;
  if (a === 'started' && b === 'navy') return `M${x1 + 17} ${y1 + 17}V${y1 + 52}H${x2}V${y2 + bh + 5}`;
  if (y1 === y2) return `M${x1 + aw} ${y1}H${x2 - bw - 5}`;
  if (ACROSS.has(`${a}>${b}`)) return `M${x1 + aw} ${y1}H${x2}V${y2 - Math.sign(y2 - y1) * (bh + 5)}`;
  return `M${x1} ${y1 + Math.sign(y2 - y1) * ah}V${y2}H${x2 - bw - 5}`;
}
const pairs = (path: readonly Step[]) => path.slice(1).map((b, i) => `${path[i]}>${b}`);
const WIRES = [...new Set(Object.values(PATHS).flatMap((p) => pairs(p.path)))].map((id) => ({ id, d: wire(...(id.split('>') as [Step, Step])) }));
const split = (name: string) => { const w = name.split(' '); const cut = Math.ceil(w.length / 2); return w.length < 2 ? [name] : [w.slice(0, cut).join(' '), w.slice(cut).join(' ')]; };

export function Flow() {
  const [which, setWhich] = useState<Case>('late');
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const path: readonly Step[] = PATHS[which].path;
  const step = path[at]!;
  const last = at === path.length - 1;
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => { if (last) { setPlaying(false); cue('done'); } else { setAt(at + 1); cue(path[at + 1] === 'ask' ? 'alert' : 'select'); } }, last ? 300 : 1300);
    return () => clearTimeout(t);
  }, [playing, at, last, path]);
  const walked = new Set(pairs(path.slice(0, at + 1)));
  const planned = new Set(pairs(path));
  const pick = (c: Case) => { setWhich(c); setAt(0); setPlaying(false); };
  return (
    <>
      <header className="page-head" data-in><div><h1>How a change is handled</h1><p className="muted">Five ways it can go. Every one ends with one batch at most.</p></div></header>
      <div className="tools flow-tools" data-in><Segments label="What happens" value={which} options={(Object.keys(PATHS) as Case[]).map((c) => ({ value: c, label: PATHS[c].name }))} onChange={pick} /></div>
      <section className="panel flow" data-in>
        <svg viewBox="0 0 1232 384" role="img" aria-label={`Workflow for: ${PATHS[which].name}. The steps are listed below.`} data-calm={still() || undefined}>
          <defs><marker id="tip-a" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L8 4L0 8Z" /></marker></defs>
          {LANES.map((l, i) => <g key={l} className="lane"><rect x="2" y={4 + i * H} width="1228" height={H - 6} rx="10" /><text transform={`translate(24 ${66 + i * H}) rotate(-90)`}>{l}</text></g>)}
          {WIRES.map((w) => <path key={w.id} className="wire" d={w.d} markerEnd="url(#tip-a)" data-on={walked.has(w.id) || undefined} data-plan={planned.has(w.id) || undefined} />)}
          {(Object.keys(STEPS) as Step[]).map((s) => {
            const [w, h] = half(s);
            const words = split(STEPS[s].name);
            const i = path.lastIndexOf(s);
            return <g key={s} className="node" transform={`translate(${px(s)} ${py(s)})`} data-kind={STEPS[s].kind} data-here={s === step || undefined} data-off={i < 0 || undefined} onClick={() => { if (i >= 0) { setAt(i); setPlaying(false); } }}>
              {STEPS[s].kind === 'gate' ? <path d={`M0 ${-h}L${w} 0L0 ${h}L${-w} 0Z`} /> : <rect x={-w} y={-h} width={w * 2} height={h * 2} rx={STEPS[s].kind === 'event' ? h : 8} />}
              {words.map((t, k) => <text key={t} y={4.5 + (k - (words.length - 1) / 2) * 14}>{t}</text>)}</g>;
          })}
        </svg>
        <div className="flow-now" aria-live="polite"><span className="flow-count">{at + 1}<small> of {path.length}</small></span><div key={step}><b>{LANES[STEPS[step].lane]}: {STEPS[step].name}</b><p>{STEPS[step].more}</p></div>
          <div className="flow-go"><button type="button" className="icon-button" aria-label="Previous step" disabled={!at} onClick={() => { setPlaying(false); setAt(at - 1); }}><Icon name="back" /></button>
            <button type="button" className="primary" onClick={() => { if (last) setAt(0); setPlaying(!playing); }}><Icon name={playing ? 'pause' : 'play'} /> {playing ? 'Pause' : last ? 'Again' : 'Play'}</button>
            <button type="button" className="icon-button" aria-label="Next step" disabled={last} onClick={() => { setPlaying(false); setAt(at + 1); }}><Icon name="arrow" /></button></div></div>
      </section>
      <ol className="panel flow-list" data-in>{path.map((s, i) => <li key={`${i}${s}`} data-here={i === at || undefined} data-past={i < at || undefined}><button type="button" aria-current={i === at ? 'step' : undefined} onClick={() => { setPlaying(false); setAt(i); }}><i>{i + 1}</i><span><b>{STEPS[s].name}</b><small>{LANES[STEPS[s].lane]}</small></span></button></li>)}</ol>
    </>
  );
}

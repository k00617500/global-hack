import { useEffect, useMemo, useState } from 'react';
import { readFrame } from '../engine/live.ts';
import { fixtures, time, type Fixture, type Strategy } from '../engine/operation.ts';
import { Builder } from '../pages/Builder.tsx';
import { batches, custom, END, preset, script, type Custom } from '../shop/scenario.ts';
import { isInk } from '../shop/catalog.ts';
import { inkFill } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { ResultScreen, type Outcome } from '../ui/ResultScreen.tsx';
import { useReadAloud } from '../ui/useReadAloud.ts';

const NAMES: Readonly<Record<Fixture, readonly [string, string]>> = {
  started: ['The press already started', 'An old “queued” reply shows up late'], queued: ['It was only queued', 'The cancel goes through'], rejected: ['The shop rejected it', 'The news takes 80 seconds'],
  race: ['The press wins the race', 'It starts as the cancel arrives'], refused: ['The cancel is refused', 'Too late to pull it'], pending: ['“We got your request”', 'And then nothing'], silent: ['Total silence', 'The shop never answers'],
};
const WHAT: Readonly<Record<Strategy, string>> = { Klərvoians: 'Waits for proof', 'Blind retry': 'Sends again at once', 'Latest reply': 'Trusts the newest message', 'Always wait': 'Never sends again' };
const ids = Object.keys(fixtures) as Fixture[];
const OUTCOMES = ids.map((f) => ({ value: f, label: NAMES[f][0], note: NAMES[f][1] }));
export function Replay({ landing = false }: { readonly landing?: boolean }) {
  const [id, setId] = useState<Fixture>('started');
  const [mine, setMine] = useState<Custom>();
  const [building, setBuilding] = useState(false);
  const [at, setAt] = useState(38);
  const scenario = useMemo(() => (mine ? custom(mine) : preset(id)), [id, mine]);
  const { lanes, config } = scenario;
  const story = useMemo(() => script(scenario), [scenario]);
  const aloud = useReadAloud(story.map((l) => l.text));
  const playing = aloud.state !== 'idle';
  const [runs, setRuns] = useState(0);
  // Choosing a case plays it: voice, transcript and replay start together.
  useEffect(() => { if (runs) aloud.play(); }, [runs]);
  // The replay keeps time with the sentence being read.
  useEffect(() => {
    if (aloud.state === 'loading') return;
    const { line, part } = aloud.place;
    if (!line && !part) return;
    const from = line ? story[line - 1]!.until : 0;
    setAt(Math.round(from + (story[line]!.until - from) * part));
  }, [aloud.place]);
  // A new case starts over from the beginning.
  const restart = () => { setAt(0); setRuns((n) => n + 1); };
  const pick = (f: Fixture) => { setMine(undefined); setBuilding(false); setId(f); restart(); };
  const runMine = (c: Custom) => { setMine(c); restart(); };
  const ending = (): Outcome => {
    const run = lanes[0]!.run;
    const last = run.frames.at(-1)!;
    const printed = last.jobs.filter((j, i) => j.state === 'started' || run.truth[i] === 'started');
    const ours = batches(run);
    const theirs = batches(lanes[1]!.run);
    const good = last.intent.goal === 'stop' ? ours === 0 : ours === 1 && printed[0]?.artwork === last.intent.preferred;
    return {
      good, reason: last.decision.reason,
      title: ours === 0 ? 'Nothing printed.' : ours > 1 ? 'Printed twice.' : isInk(printed[0]!.artwork) ? `Printed once, in ${printed[0]!.artwork}.` : `Printed once: ${printed[0]!.artwork}.`,
      figures: [[String(ours), 'batches by Klərvoians'], [String(theirs), 'batches by blind retry'], [String(Math.max(0, theirs - ours)), 'paid for and wasted']],
    };
  };
  return (
    <section className={landing ? 'proof' : 'panel proof'} data-in>
      <header>{landing ? <h2>One lost reply. Four ways to handle it.</h2> : <h3>One lost reply, four ways to handle it</h3>}<p className="muted">Pick what the shop really did, or write your own order and last-minute revision. Each strategy only knows what has arrived.</p></header>
      <div className="proof-picks" role="group" aria-label="Scenarios">
        {ids.map((f) => <button key={f} type="button" aria-pressed={!mine && !building && id === f} title={NAMES[f][1]} onClick={() => pick(f)}>{NAMES[f][0]}</button>)}
        <button type="button" data-own aria-pressed={building || Boolean(mine)} aria-expanded={building} onClick={() => setBuilding((v) => !v)}><Icon name="spark" size={16} /> Build your own</button>
      </div>
      {building && <Builder outcomes={OUTCOMES} onRun={runMine} />}
      <div className="proof-tools"><button type="button" className="primary" onClick={() => { if (playing) aloud.stop(); else { setAt(0); aloud.play(); } }}><Icon name={playing ? 'pause' : 'play'} /> {playing ? 'Stop' : 'Play'}</button><output>{time(config, at)}</output></div>
      <aside className="narrator" aria-label="Narrator">
        <Icon name="spark" />
        <div>
          <ol role="list" aria-label="Transcript">{story.map((l, i) => <li key={l.text} data-now={playing && aloud.state === 'playing' && aloud.place.line === i ? true : undefined}>{l.text}</li>)}</ol>
          <p className="muted small" aria-live="polite">{aloud.state === 'loading' ? 'Getting the voice…' : aloud.device ? 'Read by your device’s voice.' : 'Play reads this aloud in a Google Gemini voice: the words are sent to Google.'}</p>
        </div>
      </aside>
      <div className="lanes">
        {lanes.map(({ s, run }) => {
          const f = readFrame(run, at);
          const printing = f.jobs.filter((j, i) => j.state === 'started' || (run.truth[i] === 'started' && at >= END)).length;
          return (
            <div className="strategy" key={s} data-latch={s === 'Klərvoians' || undefined}>
              <div><b>{s}</b><small>{WHAT[s]}</small></div>
              <div className="strategy-lane"><i className="closes" style={{ left: `${(config.duration / END) * 100}%` }} />
                {f.jobs.map((j, i) => <span key={i} data-state={j.state} style={{ ...inkFill(isInk(j.artwork) ? j.artwork : scenario.config.initial), left: `${(j.sent / END) * 100}%`, width: `${Math.max(0.8, ((Math.min(at, END) - j.sent) / END) * 100)}%`, top: `${i * 50}%` }}>{j.artwork}</span>)}
                <i className="head" style={{ left: `${(at / END) * 100}%` }} /></div>
              <div className="verdict" data-bad={printing > 1 || undefined}>{at >= END ? <><strong>{printing}</strong><small>{printing > 1 ? 'printed and paid twice' : printing ? 'batch printed' : 'nothing printed'}</small></> : <><strong>{f.jobs.length}</strong><small>{f.jobs.length > 1 ? 'orders sent' : 'order sent'}</small></>}</div>
            </div>);
        })}
      </div>
      <input type="range" min={0} max={END} value={at} aria-label="Time" aria-valuetext={time(config, at)} onChange={(e) => { aloud.stop(); setAt(Number(e.target.value)); }} />
      <ResultScreen show={at >= END && !playing} outcome={ending()} onAgain={() => { setAt(0); aloud.play(); }} />
      {landing && <a className="text-link" href="#lab">Open the full replay with your own message <Icon name="arrow" size={16} /></a>}
    </section>
  );
}

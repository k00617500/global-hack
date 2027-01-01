import { useEffect, useMemo, useState } from 'react';
import { readFrame, simulateLive } from '../engine/live.ts';
import { canonical, fixtures, strategies, time, type Fixture, type Strategy } from '../engine/operation.ts';
import { inkFill, Select } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { still } from '../ui/Mark.tsx';
import { Ping } from '../ui/Ping.tsx';

const END = 145;
const CLOCK = Array.from({ length: END }, (_, i) => ({ at: i + 1 }));
const NAMES: Readonly<Record<Fixture, readonly [string, string]>> = {
  started: ['The press already started', 'An old “queued” reply shows up late'], queued: ['It was only queued', 'The cancel goes through'], rejected: ['The shop rejected it', 'The news takes 80 seconds'],
  race: ['The press wins the race', 'It starts as the cancel arrives'], refused: ['The cancel is refused', 'Too late to pull it'], pending: ['“We got your request”', 'And then nothing'], silent: ['Total silence', 'The shop never answers'],
};
const WHAT: Readonly<Record<Strategy, string>> = { Latch: 'Waits for proof', 'Blind retry': 'Sends again at once', 'Latest reply': 'Trusts the newest message', 'Always wait': 'Never sends again' };
const ids = Object.keys(fixtures) as Fixture[];
/** Every scenario against every way of handling it, run in the page. */
export const totals = () => strategies.map((s) => {
  const runs = ids.map((f) => simulateLive(canonical(f), CLOCK, s).metrics);
  return { strategy: s, twice: runs.reduce((n, m) => n + m.duplicates, 0), missed: runs.filter((m) => m.missed).length, runs: runs.length };
});
export function Proof() {
  const [id, setId] = useState<Fixture>('started');
  const [at, setAt] = useState(38);
  const [playing, setPlaying] = useState(false);
  const lanes = useMemo(() => strategies.map((s) => ({ s, run: simulateLive(canonical(id), CLOCK, s) })), [id]);
  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => setAt((v) => Math.min(END, v + 1)), 90);
    return () => window.clearInterval(t);
  }, [playing]);
  useEffect(() => { if (at >= END) setPlaying(false); }, [at]);
  const config = lanes[0]!.run.config;
  const latch = readFrame(lanes[0]!.run, at);
  const pick = (f: Fixture) => { setId(f); setAt(still() ? END : 0); setPlaying(!still()); };
  return (
    <section className="proof" id="proof" data-reveal>
      <header><h2>One lost reply. Four ways to handle it.</h2><p>Red posters were sent at {time(config, 0)}. At {time(config, 18)} the customer asks for navy. The screen says nothing has arrived.</p></header>
      <div className="proof-tools"><Select label="What the shop really did" value={id} options={ids.map((f) => ({ value: f, label: NAMES[f][0], note: NAMES[f][1] }))} onChange={pick} />
        <button type="button" className="primary" onClick={() => { if (at >= END) setAt(0); setPlaying(!playing); }}><Icon name={playing ? 'pause' : 'play'} /> {playing ? 'Pause' : 'Play'}</button><output>{time(config, at)}</output></div>
      <div className="lanes">
        {lanes.map(({ s, run }) => {
          const f = readFrame(run, at);
          const printing = f.jobs.filter((j, i) => j.state === 'started' || (run.truth[i] === 'started' && at >= END)).length;
          return (
            <div className="strategy" key={s} data-latch={s === 'Latch' || undefined}>
              <div><b>{s}</b><small>{WHAT[s]}</small></div>
              <div className="strategy-lane"><i className="closes" style={{ left: `${(config.duration / END) * 100}%` }} />
                {f.jobs.map((j, i) => <span key={i} data-state={j.state} style={{ ...inkFill(j.artwork), left: `${(j.sent / END) * 100}%`, width: `${Math.max(0.8, ((Math.min(at, END) - j.sent) / END) * 100)}%`, top: `${i * 50}%` }}>{j.artwork}</span>)}
                <i className="head" style={{ left: `${(at / END) * 100}%` }} /></div>
              <div className="verdict" data-bad={printing > 1 || undefined}>{at >= END ? <><strong>{printing}</strong><small>{printing > 1 ? 'printed and paid twice' : printing ? 'batch printed' : 'nothing printed'}</small></> : <><strong>{f.jobs.length}</strong><small>{f.jobs.length > 1 ? 'orders sent' : 'order sent'}</small></>}</div>
            </div>);
        })}
      </div>
      <input type="range" min={0} max={END} value={at} aria-label="Time" aria-valuetext={time(config, at)} onChange={(e) => { setPlaying(false); setAt(Number(e.target.value)); }} />
      {latch.jobs.some((j) => j.state === 'started') && <Ping key={id} title="Press has started">The first ink is printing, so Latch orders nothing else.</Ping>}
      <p className="proof-say" aria-live="off"><b>Latch</b> {latch.decision.reason}</p>
      <a className="text-link" href="#lab">Open the full replay with your own message <Icon name="arrow" size={16} /></a>
    </section>
  );
}

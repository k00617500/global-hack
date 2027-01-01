import { useState } from 'react';
import { learn, MOVES, type Learned } from '../analytics/learn.ts';
import { SCORES } from '../data/reader.ts';
import { sense } from '../shop/reader.ts';
import { SLACK } from '../engine/operation.ts';
import { Bars, Figure, Kpi, Kpis } from '../ui/charts.tsx';
import { Icon } from '../ui/Icon.tsx';
import { cue } from '../ui/Sound.tsx';
import { useDesk } from './nav.tsx';

const pct = (n: number) => `${Math.round(n * 100)}%`;
const MEANT = { change: 'wants a change', keep: 'wants it kept as is', stop: 'wants to stop', pause: 'wants to wait', go: 'says go ahead', problem: 'reports a problem', talk: 'is just talking' } as const;
const ENDS = [['wanted', 'Got the new ink'], ['first', 'Kept the first ink'], ['nothing', 'Got nothing'], ['twice', 'Printed twice']] as const;
let memo: { readonly seed: number; readonly out: Learned } | undefined;
const trained = (seed: number) => (memo?.seed === seed ? memo.out : (memo = { seed, out: learn(seed) }).out);

function Timing() {
  const [seed, setSeed] = useState(7);
  const l = trained(seed);
  const top = Math.max(...l.values.flatMap((v) => [v.cancel, v.wait]));
  const line = (pick: 'cancel' | 'wait') => l.values.map((v, i) => `${i ? 'L' : 'M'}${(v.left / 120) * 1000} ${150 - Math.max(0, pick === 'cancel' ? v.cancel : v.wait) / top * 140}`).join('');
  return (
    <>
      <div className="tools" data-in><p className="muted">A Q-learning agent practises {l.rounds.toLocaleString()} change requests in your browser, on a model of the press.</p><button type="button" onClick={() => { setSeed(seed + 1); cue('done'); }}><Icon name="again" /> Train again</button></div>
      <Kpis>
        <Kpi name="Too late to cancel below" value={`${l.threshold} s`} note={`Klərvoians uses ${SLACK} s`} help="What the agent found: with less time than this left, cancelling no longer beats waiting. The rule in the engine was set from this." />
        <Kpi name="Printed twice while learning" value={String(l.practice.shielded)} note={`${l.practice.open.toLocaleString()} without the shield`} help="The shield removes any action that could print twice before the learner can try it." />
        <Kpi name="Got the new ink" value={pct(l.shielded.wanted / 2000)} note={`${pct(l.open.wanted / 2000)} without the shield`} help="Share of 2,000 unseen requests, including ones that arrive far too late." />
      </Kpis>
      <div className="grid">
        <div data-in data-span="7"><Figure title="What each move is worth, by time left" note="Where the cancel line is above the waiting line, cancelling is the better move." head={['Seconds left', 'Cancel', MOVES[0]]} rows={l.values.map((v) => ({ name: `${v.left} s`, cells: [v.cancel.toFixed(2), v.wait.toFixed(2)] }))} legend={<><span><i />Cancel</span><span><i data-b />Wait</span></>}>
          <div className="plot short"><svg viewBox="0 0 1000 152" preserveAspectRatio="none" aria-hidden="true">
            <line className="cross" x1={(l.threshold / 120) * 1000} x2={(l.threshold / 120) * 1000} y1="0" y2="152" vectorEffect="non-scaling-stroke" />
            <path className="line first" d={line('cancel')} vectorEffect="non-scaling-stroke" /><path className="line" d={line('wait')} vectorEffect="non-scaling-stroke" /></svg><div className="axis"><span>0 s left</span><span>2 min left</span></div></div></Figure></div>
        <div data-in data-span="5"><Figure title="How 2,000 requests ended" note="With the shield, on requests it never practised." head={['Ending', 'With shield', 'Without']} rows={ENDS.map(([k, name]) => ({ name, cells: [String(l.shielded[k]), String(l.open[k])] }))}><Bars format={String} rows={ENDS.map(([k, name]) => ({ name, value: l.shielded[k] }))} /></Figure></div>
      </div>
    </>
  );
}
function Language() {
  const [text, setText] = useState('pwede bang navy na lang?');
  const s = text.trim() ? sense(text) : undefined;
  const flags = s && s.worry >= SCORES.cut;
  const models = [['Letter groups', SCORES.ngram], ['Convolutional network', SCORES.cnn], ['Both together', SCORES.both]] as const;
  return (
    <div className="grid">
      <section className="panel" data-in data-span="12"><h3>Try the reader</h3><p className="muted small">It runs on this device. Type in any of {SCORES.languages} languages.</p>
        <label className="text"><span>Message</span><input value={text} maxLength={300} onChange={(e) => setText(e.target.value)} /></label>
        <p className="verdict" data-flag={flags || undefined} role="status"><Icon name={flags ? 'alert' : 'check'} />{s ? <span><b>{flags ? 'Hold and ask' : 'Let the press carry on'}</b>It thinks this {MEANT[s.likely]} ({pct(s.share)} sure), {s.tone}.</span> : <span><b>Nothing to read</b></span>}</p></section>
      <div data-in data-span="6"><Figure title="Requests caught" note={`Share of job requests that would hold the press. Tested on phrases it never saw (${SCORES.phrases.toLocaleString()} in all).`} head={['Reader', 'Caught', 'Needless pauses']} rows={models.map(([name, m]) => ({ name, cells: [pct(m.caught), pct(m.needless)] }))}><Bars format={pct} rows={models.map(([name, m]) => ({ name, value: m.caught }))} /></Figure></div>
      <div data-in data-span="6"><Figure title="Small talk that still paused" note="Lower is better. This is the price of catching nine requests in ten." head={['Reader', 'Needless pauses']} rows={models.map(([name, m]) => ({ name, cells: [pct(m.needless)] }))}><Bars format={pct} rows={models.map(([name, m]) => ({ name, value: m.needless, b: true }))} /></Figure></div>
      <section className="panel" data-in data-span="12"><h3>What the testing says</h3><ul className="findings">
        <li><b>Sentiment alone does not work here.</b> Holding only unhappy messages caught {pct(SCORES.tone.caught)} of requests. People ask for a new colour cheerfully.</li>
        <li><b>The convolutional network helps a little, not a lot.</b> Alone it paused {pct(SCORES.cnn.needless)} of small talk against {pct(SCORES.ngram.needless)} for letter groups. Averaging the two gave {pct(SCORES.both.needless)}.</li>
        <li><b>It is a tripwire, not a judge.</b> It can only make Klərvoians stop and ask. Messages the plain rules understand never reach it.</li>
        <li><b>“Every language” is a limit worth stating.</b> It learned {SCORES.languages}, from sentences we wrote. Languages it never saw are untested with native speakers.</li>
      </ul></section>
    </div>
  );
}
export function Learning() {
  const [tab, setTab] = useState<'timing' | 'words'>('timing');
  return (
    <>
      <header className="page-head" data-in><h1>What it learned</h1><div className="segments" role="group" aria-label="Which model">{(['timing', 'words'] as const).map((t) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>{t === 'timing' ? 'When to cancel' : 'Reading messages'}</button>)}</div></header>
      {tab === 'timing' ? <Timing /> : <Language />}
    </>
  );
}
const WORK = [
  { area: 'Never trust silence', who: 'Helland, ACM Queue, 2012', title: 'Idempotence Is Not a Medical Condition', says: 'Messages get lost, repeated and reordered, so a request may be retried while the first one still took effect.', here: 'A second order waits for the press’s final word. Replies are ordered by the press’s clock.', url: 'https://doi.org/10.1145/2181796.2187821', view: 'flow' },
  { area: 'Learning inside limits', who: 'Alshiekh and others, AAAI, 2018', title: 'Safe Reinforcement Learning via Shielding', says: 'A shield that removes unsafe actions lets an agent learn without ever breaking the safety rule.', here: 'The timing agent cannot try an action that could print twice, even while practising.', url: 'https://doi.org/10.1609/aaai.v32i1.11797', view: 'learning' },
  { area: 'Learning from outcomes', who: 'Watkins and Dayan, Machine Learning, 1992', title: 'Q-learning', says: 'An agent can learn the worth of each action from what follows it, without being given the odds.', here: 'It learns how late is too late to cancel.', url: 'https://doi.org/10.1007/BF00992698', view: 'learning' },
  { area: 'Waiting times', who: 'Kaplan and Meier, JASA, 1958', title: 'Nonparametric Estimation from Incomplete Observations', says: 'Cases that ended before the event still carry information and should be counted.', here: 'Cancelled orders count as “had not started yet” in the chance shown to you.', url: 'https://doi.org/10.1080/01621459.1958.10501452', view: 'decide' },
  { area: 'Saying “I am not sure”', who: 'Geifman and El-Yaniv, NeurIPS, 2017', title: 'Selective Classification for Deep Neural Networks', says: 'A model that may decline to answer can keep its error low on what it does answer.', here: 'When a message is unclear, Klərvoians asks and does not act.', url: 'https://arxiv.org/abs/1705.08500', view: 'learning' },
  { area: 'Text as letters', who: 'Zhang, Zhao and LeCun, NeurIPS, 2015', title: 'Character-level Convolutional Networks for Text Classification', says: 'Convolutions over characters can classify text without word lists for each language.', here: 'One of the two small readers. We measured it against simple letter counting.', url: 'https://arxiv.org/abs/1509.01626', view: 'learning' },
  { area: 'Who acts, and when', who: 'Horvitz, CHI, 1999', title: 'Principles of Mixed-Initiative User Interfaces', says: 'An assistant should weigh the cost of acting wrongly, and ask when it is uncertain.', here: 'Klərvoians prices each choice, shows it, and leaves unclear cases to a person.', url: 'https://doi.org/10.1145/302979.303030', view: 'decide' },
] as const;
export function Research() {
  const { go } = useDesk();
  return (
    <>
      <header className="page-head" data-in><div><h1>Research behind it</h1><p className="muted">Published work each part leans on. These papers did not test Klərvoians. Our own numbers are under Results.</p></div></header>
      <div className="grid">{WORK.map((w) => (
        <article className="panel paper" key={w.title} data-in data-span="6"><span>{w.area}</span><h3>{w.title}</h3><small>{w.who}</small><p>{w.says}</p><p><b>In Klərvoians:</b> {w.here}</p>
          <footer><button type="button" className="quiet" onClick={() => go(w.view)}>See it work <Icon name="arrow" /></button><a href={w.url} target="_blank" rel="noreferrer">Read the paper</a></footer></article>))}</div>
    </>
  );
}

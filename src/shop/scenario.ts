/**
 * The scenarios on the front page: an order, a late revision, and what the press really did. This builds
 * the run for each and tells it in plain words. Every claim is read from the run, never invented.
 */
import { simulateLive } from '../engine/live.ts';
import { canonical, strategies, time, type Config, type Edit, type Fixture, type Input, type Strategy } from '../engine/operation.ts';
import { readRequest } from './advise.ts';

export const END = 145;
const CLOCK: readonly Input[] = Array.from({ length: END }, (_, i) => ({ at: i + 1 }));

export interface Custom { readonly product: string; readonly quantity: number; readonly ink: string; readonly revision: string; readonly at: number; readonly press: Fixture }
export interface Scenario { readonly config: Config; readonly lanes: readonly { readonly s: Strategy; readonly run: ReturnType<typeof simulateLive> }[]; readonly askedAt: number; readonly said: string; readonly reading: string; readonly what: string }

export function readRevision(text: string, ink: string): Edit {
  const words = text.toLowerCase();
  if (/\bnever ?mind\b/.test(words)) return { text, goal: 'keep' };
  // "Please don't cancel it" must never read as a cancellation.
  if (/\b(no|not|never|don'?t|do not|without)\b|n['’]t\b/.test(words)) return { text, goal: 'clarify' };
  if (/\b(stop|cancel)/.test(words)) return { text, goal: 'stop', cancel: true };
  if (/\b(keep|original)\b/.test(words)) return { text, goal: 'keep' };
  const asked = readRequest(text);
  return asked?.ink && asked.ink !== ink ? { text, goal: 'switch', artwork: asked.ink } : { text, goal: 'clarify' };
}
const meaning = (e: Edit) => (e.goal === 'switch' ? `a change to ${e.artwork}` : e.goal === 'stop' ? 'a cancellation' : e.goal === 'keep' ? 'keep the original' : 'unclear, so it has to ask');

export function preset(id: Fixture): Scenario {
  const config = canonical(id);
  const lanes = strategies.map((s) => ({ s, run: simulateLive(config, CLOCK, s) }));
  return { config, lanes, askedAt: 18, said: 'Navy please', reading: 'a change to Navy', what: 'posters' };
}
export function custom(c: Custom): Scenario {
  const { preset: _, ...base } = canonical(c.press);
  const config: Config = { ...base, quantity: c.quantity, initial: c.ink, alternative: c.ink === 'Navy' ? 'Red' : 'Navy', label: c.product };
  const edit = readRevision(c.revision.slice(0, 200), c.ink);
  const inputs = [...CLOCK, { at: c.at, edit }].sort((a, b) => a.at - b.at);
  const lanes = strategies.map((s) => ({ s, run: simulateLive(config, inputs, s) }));
  return { config, lanes, askedAt: c.at, said: c.revision, reading: meaning(edit), what: c.product.toLowerCase() };
}
export function batches(run: ReturnType<typeof simulateLive>): number {
  return run.frames.at(-1)!.jobs.filter((j, i) => j.state === 'started' || run.truth[i] === 'started').length;
}
/** The story so far at a moment, one line per thing that has happened. */
export function narrate(s: Scenario, at: number): readonly string[] {
  const { config } = s;
  const [mine, blind] = [s.lanes[0]!.run, s.lanes[1]!.run];
  const frame = mine.frames.findLast((f) => f.at <= at) ?? mine.frames[0]!;
  const lines = [`At ${time(config, 0)}, ${config.quantity} ${s.what} in ${config.initial} went to the press.`];
  if (at >= s.askedAt) lines.push(`${time(config, s.askedAt)}, a last-minute revision: “${s.said}”. That reads as ${s.reading}.`);
  const second = blind.frames.find((f) => f.jobs.length > 1)?.at;
  const blindAt = blind.frames.find((f) => f.at === second);
  const unknown = blindAt && ['unknown', 'queued'].includes(blindAt.jobs[0]!.state);
  if (second !== undefined && at >= second) lines.push(`Sending again at once has already put a second order in the queue${unknown ? ', without knowing what happened to the first' : ''}.`);
  if (at >= s.askedAt) lines.push(`Klərvoians: ${frame.decision.reason}`);
  if (at >= END) {
    const ours = batches(mine);
    const theirs = batches(blind);
    lines.push(theirs > ours
      ? `Result: Klərvoians printed ${ours || 'no'} batch${ours > 1 ? 'es' : ''}. Blind retry printed ${theirs}, so ${theirs - ours} would be paid for and thrown away.`
      : `Result: Klərvoians printed ${ours || 'no'} batch${ours > 1 ? 'es' : ''}, and this time blind retry got away with it. Try another outcome to see where it does not.`);
  }
  return lines;
}

/** A sentence of the read-aloud story, and how far the replay has got when it ends. */
export interface Line { readonly text: string; readonly until: number }
/** The same story as a person would say it: no clock readings, short sentences, easy joins. What is read is what is shown. */
export function script(s: Scenario): readonly Line[] {
  const { config } = s;
  const ours = batches(s.lanes[0]!.run);
  const theirs = batches(s.lanes[1]!.run);
  const end = s.lanes[0]!.run.frames.at(-1)!.decision.reason;
  const silent = s.lanes[0]!.run.frames.find((f) => f.at >= s.askedAt)?.jobs[0]?.state === 'unknown';
  const count = (n: number) => (n === 0 ? 'nothing' : n === 1 ? 'one batch' : `${n} batches`);
  const later = (seconds: number) => Math.min(END, s.askedAt + seconds);
  return [
    { text: `Okay, so here’s what happened. An order for ${config.quantity} ${s.what}, in ${config.initial.toLowerCase()}, went off to the press.`, until: s.askedAt },
    { text: `Then, ${s.askedAt} seconds later, the customer came back and said, “${s.said.slice(0, 200).replace(/[.!?]+$/, '')}.”`, until: later(3) },
    { text: silent ? 'Now, the tricky part: nobody had heard back from the press yet.' : 'Now, the first order was already out at the press.', until: later(30) },
    { text: `Here’s where Klərvoians landed. ${end}`, until: Math.max(later(30), 120) },
    { text: theirs > ours
      ? `So in the end, Klərvoians printed ${count(ours)}. Just sending it again would have printed ${count(theirs)}, and someone pays for that.`
      : `So in the end, Klərvoians printed ${count(ours)}. This time, sending again got lucky. It won’t always.`, until: END },
  ];
}

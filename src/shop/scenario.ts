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
/** What is particular to one story: how it opens, what happens, and what to take from it. */
interface Tale { readonly open: string; readonly turn: string; readonly twist: string; readonly lesson: string }
const TALES: Readonly<Record<Fixture, Tale>> = {
  started: { open: 'This one is about old news.', turn: 'While the change was being handled, a reply turned up saying the job was still waiting in line.',
    twist: 'But that reply was written earlier. By the shop’s own clock, paper was already moving.', lesson: 'Read a message by when it was written, not by when it lands.' },
  queued: { open: 'Here’s the good day.', turn: 'The job was still waiting its turn, so there was time to pull it.',
    twist: 'The shop came back and confirmed the first order was cancelled. Only that opens the door to a new one.', lesson: 'Wait for the confirmed cancel, then order again.' },
  rejected: { open: 'In this one, the shop says no before anyone prints.', turn: 'The customer wanted something different while the first order was still out.',
    twist: 'Then the news arrived: the shop had rejected the first order. It took a while to get here.', lesson: 'A rejected order is finished, so it can be safely replaced.' },
  race: { open: 'This is a photo finish.', turn: 'A cancel was on its way to the shop while the press was getting ready.',
    twist: 'The two crossed, and the press got there first. Paper moved before the cancel could land.', lesson: 'Sending a cancel is not the same as stopping a press.' },
  refused: { open: 'Sometimes the answer is simply no.', turn: 'The cancel reached the shop, and the shop would not pull the job.',
    twist: 'A refused cancel does not mean the order is gone. It means it is very much alive.', lesson: 'While the first order lives, nothing else gets ordered.' },
  pending: { open: 'This one sounds reassuring, and that is the trap.', turn: 'The shop wrote back: we got your request.',
    twist: 'And then nothing. Getting a request is not the same as acting on it.', lesson: 'A polite receipt proves nothing about the order.' },
  silent: { open: 'Now for the quietest one.', turn: 'The change went out, and nothing at all came back.',
    twist: 'No yes, no no, no update. Silence can hide a job that is already printing.', lesson: 'When nobody answers, do not guess.' },
};
const OWN: Tale = { open: 'This is your own story.', turn: 'The change arrived with the first order already on its way.',
  twist: 'Every reply from the press was weighed by when it was written.', lesson: 'Order again only when the first is proven dead.' };
/** The same story as a person would say it: no clock readings, short sentences, easy joins. What is read is what is shown. */
export function script(s: Scenario): readonly Line[] {
  const { config } = s;
  const tale = config.preset ? TALES[config.preset] : OWN;
  const ours = batches(s.lanes[0]!.run);
  const theirs = batches(s.lanes[1]!.run);
  const end = s.lanes[0]!.run.frames.at(-1)!.decision.reason;
  const count = (n: number) => (n === 0 ? 'nothing' : n === 1 ? 'one batch' : `${n} batches`);
  const later = (seconds: number) => Math.min(END, s.askedAt + seconds);
  return [
    { text: `${tale.open} An order for ${config.quantity} ${s.what}, in ${config.initial.toLowerCase()}, went off to the press.`, until: s.askedAt },
    { text: `${s.askedAt} seconds in, the customer said, “${s.said.slice(0, 200).replace(/[.!?]+$/, '')}.” ${tale.turn}`, until: later(3) },
    { text: tale.twist, until: later(30) },
    { text: `So Klərvoians made the call. ${end}`, until: Math.max(later(30), 120) },
    { text: `${theirs > ours
      ? `It printed ${count(ours)}. Just sending again would have printed ${count(theirs)}, and someone pays for that.`
      : `It printed ${count(ours)}, and this time sending again got lucky.`} ${tale.lesson}`, until: END },
  ];
}

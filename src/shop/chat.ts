import { dead, type Config, type Edit, type Intent } from '../engine/operation.ts';
import { readLocally } from './ask.ts';
import { INK_NAMES } from './catalog.ts';
import { frameOf, replay, stageOf, type FrameNow } from './run.ts';
import { current, instruct, say } from './store.ts';
import type { Live } from './types.ts';

/** `sure` means the whole message is one of the fixed phrases, which have exactly one meaning. */
export type Heard = Edit & { readonly sure: boolean };

const CHANGE = /\b(switch|change|changed|make|want|use|prefer|print|swap|go with|go back|back to|instead)\b/;
const STOP = /\b(stop(?! by\b)|cancel(l?ed|l?ing)?)\b/;
/** Ways of taking something back that name no verb of change. */
const HOLDBACK = /\b(keep|leave|original|never ?mind|forget|hold|(?<!can'?t )wait|no longer|undo|go back|abort|scrap|scratch|nvm|revert|ignore|bother|any ?more|chang(e|ed) my mind|withdraw|delete|drop it|skip it|call it off|refund)\b/;
const NOT = /\b(no|not|never|don'?t|do not|without)\b|n't\b/;
const PLAIN_STOP = /^\s*stop( printing)?[.!\s]*$/i;
const NEW_INK = /\b(switch to|change (the )?(colou?r|ink))\b/;

const inksIn = (words: string) => INK_NAMES.filter((n) => new RegExp(`\\b${n.toLowerCase()}\\b`).test(words));
/** Whether a message may want something changed. */
const asks = (words: string) => STOP.test(words) || NEW_INK.test(words) || HOLDBACK.test(words) || (NOT.test(words) && !smallTalk(words))
  || (CHANGE.test(words) && inksIn(words).length > 0);
/** Chat that is plainly only chat. While an order waits on the press, nothing else is taken to be harmless. */
const TALK = /^((ok(ay)?|great|perfect|cool|nice|yes|noted|got it|thanks|thank you|so much|looks good|no rush|see you( soon)?|any (news|update)( yet)?|can'?t wait( to see it)?|i'?ll stop by( (today|tomorrow|tonight|later|soon))?)(\s+|$))+$/;
const smallTalk = (words: string) => words.split(/[.!?,;]+/).map((p) => p.trim()).filter(Boolean).every((p) => TALK.test(p));

/** What a chat message is asking for, if anything. Ordinary talk gives null. */
export function hear(text: string, config: Config, last: Intent, waiting = last.goal === 'switch'): Heard | null {
  const words = text.toLowerCase().replace(/’/g, "'");
  const plain = text.replace(/^\s*(please|pls)[, ]+|[, ]+(please|pls)(?=[.!\s]*$)/gi, '');
  // Asking for the first ink again is asking to keep it. The engine's phrases do not cover that.
  if (new RegExp(`^\\s*(actually, )?(switch( back)? to|use|prefer|go back to|back to) (the )?${config.initial}( instead| again)?[.!\\s]*$`, 'i').test(plain)) return { text, goal: 'keep', sure: true };
  const exact = readLocally(plain, config, last);
  if (exact.goal === 'stop' && !PLAIN_STOP.test(plain)) return { text, goal: 'stop', cancel: false, sure: false };
  if (exact.goal !== 'clarify') return { ...exact, text, sure: true };
  if (waiting ? smallTalk(words) : !asks(words)) return null;
  const inks = inksIn(words);
  const other = inks.find((n) => n.toLowerCase() !== config.initial.toLowerCase());
  const stop = STOP.test(words);
  if (!stop && !inks.length && !NOT.test(words) && /\b(keep|original|go back)\b/.test(words)) return { text, goal: 'keep', sure: false };
  // Anything with a "not" in it, or two inks, could mean the opposite of its keywords.
  if (NOT.test(words) || inks.length > 1 || (stop && other) || (!stop && !inks.length)) return { text, goal: 'clarify', sure: false };
  if (stop) return { text, goal: 'stop', cancel: false, sure: false };
  return other ? { text, goal: 'switch', artwork: other, cancel: false, sure: false } : { text, goal: 'keep', sure: false };
}

/** What Latch can honestly say it did, read from the order after the change. */
export function outcome(frame: FrameNow, edit: Edit): string {
  const job = frame.jobs.at(-1)!;
  const first = frame.jobs[0]!;
  const { code } = frame.decision;
  const pending = job.cancelAt !== undefined && !job.refused && !dead(job);
  const started = frame.jobs.find((j) => j.state === 'started');
  const refused = job.refused && !dead(job) ? `The press refused to cancel ${job.artwork}, so it may still print.` : '';
  const tooLate = refused ? ` ${refused}` : pending ? ` I had already asked to cancel ${job.artwork}, and that cannot be taken back.` : '';
  if (code === 'CONFLICT') return 'The press has sent conflicting reports, so I am holding every change. Nothing new will be sent.';
  if (started) return `${started.artwork} is already on the press, so nothing else will be ordered. That would print the job twice.`;
  if (code === 'CLOSED') return `The queue has closed, so nothing new will be sent.${tooLate}`;
  if (edit.goal === 'hold') return `Noted. I will not send anything new.${tooLate}`;
  if (edit.goal === 'stop') {
    if (dead(job)) return 'Stopped. Nothing will print.';
    return `${refused || (pending ? `Stopping. I asked the press to cancel ${job.artwork}.` : `Stopping. ${job.artwork} was not cancelled, so it may still print.`)} Nothing else will be sent.`;
  }
  const wanted = edit.goal === 'keep' ? first.artwork : edit.artwork!;
  if (code === 'CLARIFY') return `The first order will not print. Tap “Yes, print ${wanted}” on the order and I will send it.`;
  if (frame.jobs.length > 1) {
    if (dead(job)) return `${job.state === 'cancelled' ? `${job.artwork} was cancelled.` : `The press cannot run ${job.artwork}.`} Nothing new will be sent.`;
    return job.artwork === wanted ? `${job.artwork} is now the one order at the press.` : `${job.artwork} has already been sent, so ${job.artwork} is what may print. Say “stop” to ask for it to be cancelled.`;
  }
  if (edit.goal === 'keep') {
    return `Keeping ${first.artwork}.${dead(first) ? ' Nothing new will be sent.' : ` I will send it again only if the press confirms the first order will not print.${tooLate}`}`;
  }
  if (refused) return `${refused} I will not order ${wanted} while it can.`;
  if (code === 'SLACK') return `There is no time left to cancel ${job.artwork}, so it will probably print and ${wanted} will not be ordered.`;
  return `${wanted} is waiting.${pending ? ` I asked the press to cancel ${job.artwork}.` : ''} I will order it only after the press confirms ${first.artwork} will not print, so you are never printed twice.`;
}

const orderOf = (id: string) => current().orders.find((o) => o.id === id);
const frameAt = (live: Live) => frameOf(replay(live, Date.now()));

/** The live order a person may change by talking about it: their own, while changes are still open. */
export function changeable(orderId: string, from: string) {
  const order = orderOf(orderId);
  if (!order?.live || order.customer !== from || stageOf(order, Date.now()) !== 'live') return undefined;
  const run = replay(order.live, Date.now());
  return run.now < run.config.duration ? { order, config: run.config, frame: frameOf(run) } : undefined;
}

/** Applies a change that was asked for in chat, and has Latch answer in the same thread. */
export function act(orderId: string, from: string, edit: Edit): boolean {
  const live = changeable(orderId, from);
  if (!live) return false;
  if (edit.goal === 'switch' && live.frame.jobs.length > 1) {
    say(orderId, 'latch', 'I send one replacement at most, and it has gone out. The ink can no longer change.');
    return true;
  }
  if (!instruct(orderId, edit)) return false;
  // Read straight from the record: a change can end the order, and it still deserves an answer.
  say(orderId, 'latch', outcome(frameAt(orderOf(orderId)!.live!), edit));
  return true;
}

/** Why a change cannot be taken here, for a message that clearly wanted one. */
function declined(thread: string, from: string, text: string) {
  const words = text.toLowerCase();
  const named = orderOf(thread === 'floor' ? /\bLT-\d+\b/i.exec(text)?.[0]?.toUpperCase() ?? '' : thread);
  // Only other people's questions are left alone. The customer's are usually requests.
  if (!named || (named.customer !== from && words.trim().endsWith('?'))) return;
  if (named.customer !== from) {
    if (PLAIN_STOP.test(text) || NEW_INK.test(words) || (CHANGE.test(words) && inksIn(words).length)) say(thread, 'latch', `Only the customer can change ${named.id}, from their order. Nothing was changed.`);
  } else if (asks(words) || /^\s*keep\b/.test(words)) {
    const printing = stageOf(named, Date.now()) === 'printing';
    say(thread, 'latch', !printing ? 'Changes are closed for this order, so nothing was changed.'
      : STOP.test(words) ? 'This is already on the press, so it cannot be stopped.' : 'This is already on the press, so nothing new was ordered. Changing it now would print the job twice.');
  }
}

/**
 * Posts a message and listens to it. Returns a reading only when Latch needs a yes before acting.
 * Whenever it has to ask, it first holds back new orders, so an older instruction cannot run meanwhile.
 */
export function send(thread: string, from: string, text: string): Heard | null {
  say(thread, from, text);
  const live = changeable(thread, from);
  if (!live) { declined(thread, from, text); return null; }
  // Waiting means the next report from the press could make Latch order again.
  const { intent, jobs } = live.frame;
  const waiting = jobs.length === 1 && (intent.goal === 'switch' || (intent.goal === 'keep' && (jobs[0]!.cancelAt !== undefined || dead(jobs[0]!))));
  const heard = hear(text, live.config, intent, waiting);
  if (!heard) return null;
  // If it could not be saved, hand the reading back: confirming it says why.
  if (heard.sure) return act(thread, from, heard) ? null : heard;
  if (!instruct(thread, { text, goal: 'clarify' })) return heard;
  const standing = live.frame.jobs.some((j) => j.cancelAt !== undefined && !j.refused && !dead(j)) ? ' A cancel I already asked for still stands.' : '';
  if (heard.goal !== 'clarify') {
    say(thread, 'latch', `Nothing new will be ordered until you answer.${standing}`);
    return heard;
  }
  say(thread, 'latch', `I am not sure what you want, so nothing new will be ordered until you say. Say “switch to” and an ink we have (${INK_NAMES.join(', ')}), “keep the original”, or “stop”.${standing}`);
  return null;
}

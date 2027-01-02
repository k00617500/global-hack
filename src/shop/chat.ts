import { dead, defaults, type Config, type Edit, type Intent } from '../engine/operation.ts';
import { readRequest } from './advise.ts';
import { advise } from './advisory.ts';
import { answer, topicOf } from './answer.ts';
import { readLocally } from './ask.ts';
import { changesPiece, describe, onlyFinishing, readRevision } from './revise.ts';
import { nameOf } from './access.ts';
import { INK_NAMES, productOf } from './catalog.ts';
import { frameOf, replay, stageOf, type FrameNow } from './run.ts';
import { inksNamed, sense, worrying } from './reader.ts';
import { answerLate, askPress, change, current, instruct, say } from './store.ts';
import type { Live, Order } from './types.ts';

/** `sure` means the whole message is one of the fixed phrases, which have exactly one meaning. */
export type Heard = Edit & { readonly sure: boolean };

const CHANGE = /\b(switch|change|changed|make|want|use|prefer|print|swap|go with|go back|back to|instead)\b/;
const STOP = /\b(stop(?! by\b)|cancel(l?ed|l?ing)?)\b/;
/** Ways of taking something back that name no verb of change. */
const HOLDBACK = /\b(keep|leave|original|never ?mind|forget|hold|(?<!can'?t )wait|no longer|undo|go back|abort|scrap|scratch|nvm|revert|ignore|bother|any ?more|chang(e|ed) my mind|withdraw|delete|drop it|skip it|call it off|refund)\b/;
const NOT = /\b(no|not|never|don'?t|do not|without)\b|n't\b/;
const PLAIN_STOP = /^\s*stop( printing)?[.!\s]*$/i;
const NEW_INK = /\b(switch to|change (the )?(colou?r|ink))\b/;

/** Something is wrong with the job as it stands, even if nobody says what to do about it. */
const WRONG = /\b(wrong|mistake|typo|misspell(ed|ing)?|upside ?down|backwards|blurry|incorrect|should (be|have been)|would (be|look) (better|nicer|great|good)|supposed to be|not what i ordered|pause)\b/;
/** A view about an ink, or a question about the reader's taste, is not an order. */
const OPINION = /\b(would you|do you (like|think)|i (really )?(like|love)|looks?|what about|how about|better|best)\b/;
const inksIn = (words: string) => INK_NAMES.filter((n) => new RegExp(`\\b${n.toLowerCase()}\\b`).test(words));
/** Whether a message may want something changed. */
const asks = (words: string) => STOP.test(words) || NEW_INK.test(words) || HOLDBACK.test(words) || (NOT.test(words) && !smallTalk(words))
  || WRONG.test(words) || (CHANGE.test(words) && inksIn(words).length > 0);
/** Chat that is plainly only chat. While an order waits on the press, nothing else is taken to be harmless. */
const TALK = /^((ok(ay)?|great|perfect|cool|nice|yes|noted|got it|thanks|thank you|so much|looks good|no rush|see you( soon)?|any (news|update)( yet)?|can'?t wait( to see it)?|i'?ll stop by( (today|tomorrow|tonight|later|soon))?)(\s+|$))+$/;
const smallTalk = (words: string) => words.split(/[.!?,;]+/).map((p) => p.trim()).filter(Boolean).every((p) => TALK.test(p));

/**
 * A whole message that can only mean "make it this ink", such as "could you switch it to navy please?".
 * It is matched from end to end, so a "not", a second ink or a doubt anywhere leaves it unmatched.
 */
const OPEN = "(?:(?:hi|hey|hello|ok|okay|actually|sorry|please|pls|klervoians|klərvoians)[\\s,!.]+)*";
const THING = "(?:it|this|that|them|(?:the|my) (?:ink|colou?r|print|job|order|design)(?: colou?r)?)";
const ASK = "(?:(?:(?:can|could) (?:you|we)|let'?s|i(?:'d| would) like(?: you)? to|i (?:want|need)(?: you)? to) )?(?:please )?";
const REQUEST = new RegExp(`^\\s*${OPEN}(?:${ASK}(?:(?:switch|change|make|turn|swap|print) ${THING} (?:(?:to|in|into|for) )?|(?:switch|change|go) (?:to|with|for) )|i(?:(?:'d| would) (?:like|prefer)| want| prefer)(?: ${THING})? (?:(?:to be )?in )?)(?:the )?(${INK_NAMES.join('|').toLowerCase()})(?:[\\s,]+(?:instead|please|pls|now|thanks|thank you|if possible|if you can))*[\\s.!?]*$`);
/** "Navy please" and "navy instead" are whole requests too. A bare "navy" is not: it may be an answer to something else. */
const SHORT = new RegExp(`^\\s*${OPEN}(?:in )?(${INK_NAMES.join('|').toLowerCase()}),? (?:please|pls|instead)[\\s.!]*$`);
const requested = (words: string) => { const named = (REQUEST.exec(words) ?? SHORT.exec(words))?.[1]; return INK_NAMES.find((n) => n.toLowerCase() === named); };
/** Pausing is always safe, so a waiting job takes it at its word. Going on again must be said in full. */
const PAUSE = /^\s*(ok(ay)?,? )?(please )?(pause|wait|hold( on| off)?|don'?t print|do not print)( (it|this|that|the (job|order|print)))?( for now| a (second|sec|moment|minute)| yet)*[\s.!]*$/;
const RESUME = /^\s*((ok(ay)?|yes|alright|please)[\s,]+)*(go ahead|carry on|continue|resume|unpause)( (it|this|with it|printing))?[\s.!]*$/;

/** A plain question about the order, with no change in it, is answered from the record instead. */
const fact = (words: string) => topicOf(words) !== undefined && !asks(words) && !inksIn(words).length;

/** What a chat message is asking for, if anything. Ordinary talk gives null. */
export function hear(text: string, config: Config, last: Intent, waiting = last.goal === 'switch'): Heard | null {
  const words = text.toLowerCase().replace(/’/g, "'");
  const plain = text.replace(/^\s*(please|pls)[, ]+|[, ]+(please|pls)(?=[.!\s]*$)/gi, '');
  // Asking for the first ink again is asking to keep it. The engine's phrases do not cover that.
  if (new RegExp(`^\\s*(actually, )?(switch( back)? to|use|prefer|go back to|back to) (the )?${config.initial}( instead| again)?[.!\\s]*$`, 'i').test(plain)) return { text, goal: 'keep', sure: true };
  const exact = readLocally(plain, config, last);
  if (exact.goal === 'stop' && !PLAIN_STOP.test(plain)) return { text, goal: 'stop', cancel: false, sure: false };
  if (exact.goal !== 'clarify') return { ...exact, text, sure: true };
  // Going back to the first ink may send it again, so a loose wording of that is still checked below.
  const ink = requested(words);
  if (ink && ink.toLowerCase() !== config.initial.toLowerCase()) return { text, goal: 'switch', artwork: ink, sure: true };
  // Naming the ink it is already in, with nothing else waiting, asks for no change at all.
  if (ink && !waiting) return { text, goal: 'keep', sure: true };
  const inks = [...new Set([...inksIn(words), ...inksNamed(text)])];
  const differs = inks.some((n) => n.toLowerCase() !== config.initial.toLowerCase());
  // Three readers look for a request: the rules, a different ink by name in any language, and the trained one.
  if (smallTalk(words) || (fact(words) && !differs)) return null;
  if (!waiting && !asks(words)) {
    const odd = worrying(text) && sense(text).likely !== 'talk';
    if (!odd && !(differs && sense(text).likely !== 'talk')) return null;
    // Nobody named another ink, and only the trained reader noticed: that is worth a question, not a guess.
    if (!differs) return { text, goal: 'clarify', sure: false };
  }
  if (OPINION.test(words) && differs && !STOP.test(words)) return { text, goal: 'clarify', sure: false };
  const other = inks.find((n) => n.toLowerCase() !== config.initial.toLowerCase());
  const stop = STOP.test(words);
  if (!stop && !inks.length && !NOT.test(words) && /\b(keep|original|go back)\b/.test(words)) return { text, goal: 'keep', sure: false };
  // Anything with a "not" in it, or two inks, could mean the opposite of its keywords.
  if (NOT.test(words) || inks.length > 1 || (stop && other) || (!stop && !inks.length)) return { text, goal: 'clarify', sure: false };
  if (stop) return { text, goal: 'stop', cancel: false, sure: false };
  return other ? { text, goal: 'switch', artwork: other, cancel: false, sure: false } : { text, goal: 'keep', sure: false };
}

/** What Klərvoians can honestly say it did, read from the order after the change. */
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

/** The customer's own job while it still waits for the press. It is one record, so it can be changed in place. */
export function waiting(orderId: string, from: string): Order | undefined {
  const order = orderOf(orderId);
  return order?.stage === 'queued' && order.customer === from ? order : undefined;
}
/** The same reader for a waiting job. Its "first ink" is the one it would print in now. */
const asConfig = (o: Order): Config => ({ ...defaults, goal: 'keep', initial: o.ink, alternative: o.ink === 'Navy' ? 'Red' : 'Navy' });
function actWaiting(o: Order, from: string, edit: Edit): boolean {
  const done = edit.goal === 'switch' ? change(o.id, { kind: 'ink', ink: edit.artwork! }, from) : edit.goal === 'stop' ? change(o.id, { kind: 'cancel' }, from)
    : edit.goal === 'hold' ? change(o.id, { kind: 'pause', why: 'person' }, from) : change(o.id, { kind: 'resume' }, from);
  if (!done) return false;
  const held = orderOf(o.id)?.heldBy;
  const still = held && held !== from && edit.goal !== 'stop' ? ` ${nameOf(current(), held)} has also paused it, so it waits for them.` : '';
  say(o.id, 'latch', (edit.goal === 'switch' ? `Done. It will print once, in ${edit.artwork}. The press had not started, so there is no second order.`
    : edit.goal === 'stop' ? 'Cancelled before it printed. Nothing will be made.'
      : edit.goal === 'hold' ? 'Paused. It will not print until you resume it.' : `It stays in ${o.ink} and keeps its place in the queue.`) + still);
  return true;
}
function hearWaiting(o: Order, from: string, text: string): Heard | null {
  const words = text.toLowerCase().replace(/’/g, "'").replace(/[, ]+(please|pls)(?=[.!\s]*$)/, '');
  if (PAUSE.test(words)) { act(o.id, from, { text, goal: 'hold' }); return null; }
  // After an open question, "go ahead" could mean either ink. Only an ordinary pause ends on it.
  if (o.hold === 'person' && RESUME.test(words)) { act(o.id, from, { text, goal: 'keep' }); return null; }
  if ((requested(words) ?? requested(text.toLowerCase())) === o.ink) { act(o.id, from, { text, goal: 'keep' }); return null; }
  const config = asConfig(o);
  const heard = hear(text, config, { goal: 'keep', preferred: o.ink, cancel: true, revision: 1, text: '' }, o.hold === 'question');
  if (!heard) {
    // The fixed readers do not know shades or "show me first", and the job must not print while that is open.
    const asked = readRequest(text);
    if (asked && (asked.preview || (asked.ink && asked.ink !== o.ink)) && change(o.id, { kind: 'pause', why: 'question' }, from))
      say(o.id, 'latch', 'I paused this job until you answer, so it cannot print the wrong way. The preview and your choices are at the top of the order.');
    return null;
  }
  // A change of layout, design, size or the like is not a muddled ink answer. It is named back and held below.
  const piece = heard.goal === 'clarify' && o.customer === from ? readRevision(text, productOf(o.product).name) : null;
  if (piece && (changesPiece(piece) || piece.size)) return null;
  // Someone who asks to see it first has not yet said to print it.
  if (heard.sure && !/\b(preview|mock ?-?up|proof|sample|show me)\b/.test(words)) return act(o.id, from, heard) ? null : heard;
  // Pause first, then ask. The press cannot start it while the question is open.
  if (!change(o.id, { kind: 'pause', why: 'question' }, from)) return heard;
  say(o.id, 'latch', heard.goal === 'clarify' ? `I paused this job because I am not sure what you want. Say “switch to” and an ink we have (${INK_NAMES.join(', ')}), “keep the original”, or “stop”.`
    : 'I paused this job until you answer, so it cannot print the wrong way. The preview and your choices are at the top of the order.');
  return heard.goal === 'clarify' ? null : heard;
}

/** Applies a change that was asked for in chat, and has Klərvoians answer in the same thread. */
export function act(orderId: string, from: string, edit: Edit): boolean {
  const still = waiting(orderId, from);
  if (still) return actWaiting(still, from, edit);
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

const START_OF = (o: Order): Intent => ({ goal: 'keep', preferred: o.ink, cancel: true, revision: 1, text: '' });
/** The press answers a late request, and Klərvoians tells the customer what that means. */
export function settleLate(id: string, moved: boolean, by: string): boolean {
  const order = orderOf(id);
  if (!order?.late || !answerLate(id, moved, by)) return false;
  const { ink } = order.late;
  if (moved) say(id, 'latch', `${by} looked: the run has started, so it stays in ${order.ink}. You are charged for one batch.`);
  else if (ink && change(id, { kind: 'ink', ink }, order.customer)) say(id, 'latch', `${by} looked: no paper had moved. The same order is back in the queue and will print once, in ${ink}.`);
  else say(id, 'latch', `${by} looked: no paper had moved. The job is back in the queue and paused. Say “switch to” and an ink, “keep the original”, or “stop”.`);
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
  } else if (named.stage === 'printing' && hear(text, asConfig(named), START_OF(named))) {
    // The press has it, but pressing Start and moving paper are not the same moment. A person has to look.
    const read = hear(text, asConfig(named), START_OF(named))!;
    if (read.goal === 'keep' && read.sure) { say(thread, 'latch', `It is printing in ${named.ink}, as you asked. Nothing changed.`); return; }
    const goal = read.goal ?? 'clarify';
    askPress(named.id, { text: text.slice(0, 280), goal, ...(read.sure && read.artwork ? { ink: read.artwork } : {}) });
    say(thread, 'latch', `The press has this job. I asked ${named.staff ? nameOf(current(), named.staff) : 'the press'} to look whether paper has moved. Nothing new is ordered either way, because that would print the job twice.`);
  } else if (asks(words) || /^\s*keep\b/.test(words)) {
    const printing = stageOf(named, Date.now()) === 'printing';
    say(thread, 'latch', !printing ? 'Changes are closed for this order, so nothing was changed.'
      : STOP.test(words) ? 'This is already on the press, so it cannot be stopped.' : 'This is already on the press, so nothing new was ordered. Changing it now would print the job twice.');
  }
}

/** Messages that were not there before. The shop keeps only the latest, so a count cannot be compared. */
const since = (had: ReadonlySet<string>) => current().messages.filter((m) => !had.has(m.id));

/** No follow-up goes unanswered, whatever state the order is in. Plain thanks needs no reply. */
function receipt(id: string, from: string, had: ReadonlySet<string>, text: string) {
  const order = orderOf(id);
  if (!order || since(had).some((m) => m.thread === id && m.from === 'latch')) return;
  if (smallTalk(text.toLowerCase().replace(/’/g, "'")) || !since(had).some((m) => m.thread === id && m.from === from)) return;
  const stage = stageOf(order, Date.now());
  const state = stage === 'printing' ? 'It is on the press, so nothing new was ordered.' : stage === 'ready' ? 'It is already printed, so nothing changed.'
    : stage === 'collected' ? 'It has been handed over, so nothing changed.' : stage === 'cancelled' ? 'It was cancelled, so nothing changed.' : 'Nothing on the order changed.';
  say(id, 'latch', `I have your message, and the shop can see it here. ${state}`);
}

/**
 * Posts a message and listens to it. Returns a reading only when Klərvoians needs a yes before acting.
 * Whenever it has to ask, it first holds back new orders, so an older instruction cannot run meanwhile.
 */
export function send(thread: string, from: string, text: string): Heard | null {
  const had = new Set(current().messages.map((m) => m.id));
  const heard = listen(thread, from, text);
  const order = orderOf(thread);
  // Klərvoians answers a question at once from the record, unless it has already spoken or is waiting for a yes.
  // Quantity, size and extras: pause a waiting job and say what happens next. A button decides.
  const revision = order?.customer === from ? readRevision(text, productOf(order.product).name) : null;
  if (revision && !heard && !since(had).some((m) => m.thread === thread && m.from === 'latch')) {
    const advice = advise(revision, stageOf(order!, Date.now()), order!.quantity, revision.extras.length > 0 && !changesPiece(revision) && !revision.size && !revision.quantity && !revision.more && !onlyFinishing(text));
    // Finishing work cannot print the wrong way, so only a change to the printed piece holds a waiting job.
    // A message that says more than the finishing asked for is not understood yet, so it holds like any change.
    const rest = advice.title === 'Check the message first';
    const held = order!.stage === 'queued' && (advice.press.length > 0 || rest) && change(thread, { kind: 'pause', why: 'question' }, from);
    say(thread, 'latch', `I read that as: ${describe(revision)}. ${advice.say}${held ? ' I paused the job until you choose, at the top of the order.' : ''}`);
  }
  if (!heard && order?.customer === from && !since(had).some((m) => m.thread === thread && m.from === 'latch')) {
    const reply = answer(current(), order, text, Date.now());
    if (reply) say(thread, 'latch', reply);
  }
  if (!heard && order?.customer === from) receipt(order.id, from, had, text);
  return heard;
}
function listen(thread: string, from: string, text: string): Heard | null {
  say(thread, from, text);
  const still = waiting(thread, from);
  if (still) return hearWaiting(still, from, text);
  const live = changeable(thread, from);
  if (!live) { declined(thread, from, text); return null; }
  // Waiting means the next report from the press could make Klərvoians order again.
  const { intent, jobs } = live.frame;
  const open = jobs.length === 1 && (intent.goal === 'switch' || (intent.goal === 'keep' && (jobs[0]!.cancelAt !== undefined || dead(jobs[0]!))));
  const heard = hear(text, live.config, intent, open);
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

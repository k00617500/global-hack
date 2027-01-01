export const version = 'live-1.2';
export const fixtures = {
  started: 'Started + stale reply', queued: 'Queued → cancelled', rejected: 'Rejected',
  race: 'Press wins', refused: 'Cancel refused', pending: 'ACK only', silent: 'Shop silent',
};
export type Fixture = keyof typeof fixtures;
export type Outcome = 'cancelled' | 'started' | 'refused' | 'silent';
export type Goal = 'switch' | 'keep' | 'stop' | 'hold' | 'clarify';
export interface Config {
  label: string; ref: string; quantity: number; cost: number; initial: string; alternative: string;
  start: string; duration: number; goal: 'keep' | 'stop' | 'switch'; cancel: boolean;
  fallback: 'keep' | 'stop' | 'ask'; review: boolean; seed: string;
  provider: 'queued' | 'started' | 'rejected' | 'silent' | 'manual' | 'normal';
  occurrence: number; delay: number; ack: number; final: number; outcome: Outcome;
  stale: boolean; duplicate: boolean; timeout: boolean; preset?: Fixture;
}
export const defaults: Config = {
  label: 'Festival posters', ref: 'R17', quantity: 80, cost: 240, initial: 'Red', alternative: 'Navy',
  start: '09:01', duration: 120, goal:'switch', cancel: true, fallback: 'keep', review:false,
  seed:'festival', provider:'queued', occurrence: 40, delay:0, ack: 8, final: 34,
  outcome:'cancelled', stale:false, duplicate:false, timeout:false,
};
export function canonical(preset: Fixture): Config {
  return { ...defaults, preset, goal:'keep', seed:preset, ack:24, final:62,
    provider: preset === 'started' || preset === 'rejected' || preset === 'silent' ? preset : 'queued',
    occurrence: preset === 'rejected' ? 80 : 40, stale:preset === 'started',
    outcome: preset === 'race' ? 'started' : preset === 'refused' ? 'refused' : preset === 'pending' ? 'silent' : 'cancelled' };
}
export function time(c: Pick<Config, "start">, seconds: number) {
  const [h,m] = c.start.split(':').map(Number);
  return new Date((h! * 3600 + m! * 60 + Math.floor(seconds)) * 1000).toISOString().slice(11,19);
}
export function validate(c: Config) {
  if (![c.label,c.ref,c.initial,c.seed].every(v => v.trim()) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(c.start)) return 'Enter the required order details and start time.';
  if (c.goal === 'switch' && !c.alternative.trim()) return 'Add another artwork or choose Keep original.';
  if (c.alternative.trim().toLowerCase() === c.initial.trim().toLowerCase()) return 'Choose two different artworks.';
  if (![c.duration,c.quantity,c.occurrence,c.delay,c.ack,c.final].every(v => Number.isInteger(v) && v >= 0 && v <= 99999) ||
    c.quantity < 1 || c.duration < 10 || c.duration > 3600 || !Number.isFinite(c.cost) || c.cost <= 0 || c.cost > 1000000) return 'Check quantity, cost and timing. Use a 10–3600 second run.';
  if (c.final < c.ack) return 'Final delay must be at least the acknowledgement delay.';
  return '';
}

export interface Intent {
  goal: Goal; preferred: string; cancel: boolean; revision: number; text: string;
}
export type Edit = { text: string; goal?: Goal; artwork?: string; cancel?: boolean };
export function revise(c: Config, last: Intent, edit: Edit): Intent {
  const text = edit.text.trim();
  const normalized = text.toLowerCase().replace(/[’]/g,"'").replace(/[.!]+$/,'').trim();
  const next = (goal: Goal, preferred = last.preferred, cancel = last.cancel): Intent =>
    ({ goal, preferred, cancel, text, revision:last.revision+1 });
  // An edit can restore permission to cancel, but never beyond what the order itself allows.
  const mayCancel = c.cancel && (edit.cancel ?? last.cancel);
  if (edit.goal === 'switch' && edit.artwork?.trim() && edit.artwork.trim().toLowerCase() !== c.initial.trim().toLowerCase())
    return next('switch', edit.artwork.trim(), mayCancel);
  if (edit.goal === 'hold' || edit.goal === 'stop' || edit.goal === 'keep') return next(edit.goal, c.initial, mayCancel);
  // A confirmed "unclear" stays unclear. Reading the words again here could act on them.
  if (edit.goal) return next('clarify');
  if (/^stop( any new submission| future work| printing)?(,? even if we miss the deadline)?$/.test(normalized)) return next('stop', c.initial);
  if (/^(do not|don't) cancel (my |the )?(original order|original)$/.test(normalized) ||
      normalized === 'do not cancel ' + c.initial.toLowerCase()) return next('keep', c.initial, false);
  if (normalized === 'keep the first color, no new batch' || normalized === 'no new batch') return next('hold', c.initial);
  if (normalized === 'keep ' + c.initial.toLowerCase() + '; no cancellation if it can be avoided') return next('keep', c.initial, false);
  if (['keep original','keep the original','keep '+c.initial.toLowerCase()].includes(normalized)) return next('keep',c.initial);
  if (normalized === 'only switch if the original cannot run and we still have time' && c.alternative)
    return next('switch', last.goal === 'switch' ? last.preferred : c.alternative, false);
  if (normalized === 'do not cancel red; navy if red was rejected' && c.initial.toLowerCase() === 'red' && c.alternative.toLowerCase() === 'navy')
    return next('switch', c.alternative, false);
  const match = normalized.match(/^(?:actually, |i changed my mind again; )?(?:switch to|prefer|use) ([a-z -]+?)(?: instead)?(?: if (?:we can|you still can|it's still possible|safe))?(?:\. if the original has (?:already )?started, keep it)?(?:\. we can only afford one run)?$/);
  const palette = ['navy','red','forest green','green','blue','charcoal','white','black','teal','orange','purple','yellow','pink','gold','sage','cream','violet','coral','lime','sky','forest','rose','graphite',c.alternative,last.preferred];
  const artwork = palette.find(a => a && a.toLowerCase() === match?.[1]);
  if (artwork && artwork.toLowerCase() !== c.initial.toLowerCase()) return next('switch',artwork);
  return next('clarify');
}

export type Status = 'queued' | 'started' | 'rejected' | 'cancelled' | 'ack' | 'refused' | 'index' | 'timeout';
export type Envelope = { target: number; status: Status; occurred: number; delivery: number; drop?: boolean; duplicate?: boolean };
export type Input = { at:number; edit?:Edit; inject?:Envelope; operator?:string; approve?:boolean };
export type Attempt = { artwork:string; sent:number; state:'unknown'|'queued'|'started'|'cancelled'|'rejected'|'conflict';
  asOf:number; cancelAt?:number; acknowledged?:boolean; refused?:boolean; everStarted?:boolean };
/** A started run is spent forever, even when a contradictory final reply arrives later. */
export const dead = (a:Attempt) => !a.everStarted && (a.state === 'cancelled' || a.state === 'rejected');
export const strategies = ['Klərvoians','Blind retry','Latest reply','Always wait'] as const;
export type Strategy = typeof strategies[number];
/** Seconds that must be left to cancel the first order. Set from the timing agent in analytics/learn.ts. */
export const SLACK = 30;
export type Plan = { action:'submit'|'cancel'|'ask'|'wait'; reason:string; code:string };

export function plan(intent:Intent, jobs:Attempt[], now:number, cutoff:number, reviewed:boolean, fallback:Config['fallback']):Plan {
  const wait = (code:string, reason:string): Plan => ({action:'wait',code,reason});
  const ask = (reason:string): Plan => ({action:'ask',code:'CLARIFY',reason});
  const job = jobs.at(-1)!;
  if (jobs.some(j=>j.state==='conflict')) return wait('CONFLICT','The shop sent conflicting evidence. Hold all changes.');
  if (jobs.some(j=>j.state==='started' || j.everStarted)) return wait('CONSUMED','The press has started. That batch cannot be stopped or replaced.');
  if (now >= cutoff) return wait('CLOSED',dead(job) ? 'The queue closed before another order could be submitted.' : 'Queue closed. No new submissions. The final print status is unresolved.');
  if (intent.goal === 'clarify') return ask('Should I keep the original, switch if safe, or stop? Changes are on hold.');
  if (intent.goal === 'hold') return wait('HOLD','No new batch authorized. Any existing job may still print.');
  if (jobs.every(dead)) {
    if (intent.goal === 'stop') return wait('REVOKED','The job cannot run. You stopped future work.');
    if (jobs.length > 1 || (fallback === 'stop' && intent.goal === 'keep')) return wait('SCOPE','No further dispatch is authorized.');
    if (!reviewed || (fallback === 'ask' && intent.goal === 'keep' && !intent.text.startsWith('Approved:')))
      return ask('The original cannot run. Approve one batch of ' + intent.preferred + '?');
    return {action:'submit', code:'ELIGIBLE', reason:'Terminal evidence released the slot. Send one ' + intent.preferred + ' batch.'};
  }
  if (job.refused) return wait('REFUSED','The shop refused cancellation. The existing job may still print.');
  if (job.cancelAt !== undefined) return wait('PENDING',job.acknowledged ?
    'The shop acknowledged the request. Only a final cancellation or rejection frees the slot.' : 'Cancellation sent. The original may still print until the shop confirms otherwise.');
  if ((intent.goal === 'stop' || (job.state==='queued' && intent.goal==='switch' && job.artwork !== intent.preferred && jobs.length===1)) && intent.cancel) {
    if (intent.goal !== 'stop' && now + SLACK > cutoff) return wait('SLACK',`Less than ${SLACK} seconds remain for cancellation and resubmission. Keep the slot reserved.`);
    return {action:'cancel',code:'AUTHORIZED_CANCEL',reason:'Request cancellation under the current instruction. Keep the slot reserved.'};
  }
  if (!intent.cancel && intent.goal !== 'keep') return wait('NO_CANCEL','Cancellation is disabled. The current job could still print.');
  return wait('RESERVED',job.state==='queued' ? 'Queued at the shop. Waiting for a final status.' :
    'No definitive reply yet. This batch may still print, so a second order is blocked.');
}

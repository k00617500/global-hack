/** May a waiting job go on the press now? Fixed rules over recorded facts, so the answer can always be explained. */
export interface GateFacts {
  readonly hold?: 'question' | 'person' | undefined;
  /** Stock units the job still lacks. */
  readonly short: number;
  readonly material: string;
  /** The job on the press, if there is one. */
  readonly busy?: string | undefined;
  /** The press may be occupied, but its reply was lost. Fail closed without claiming a confirmed start. */
  readonly uncertainBusy?: boolean | undefined;
  /** Another job is in its last seconds before the press starts. */
  readonly arming?: string | undefined;
}
export interface Gate { readonly verdict: 'start' | 'pause' | 'wait'; readonly code: 'QUESTION' | 'HELD' | 'SHORT' | 'BUSY' | 'CLEAR'; readonly reason: string }

export function gate(f: GateFacts): Gate {
  if (f.hold === 'question') return { verdict: 'pause', code: 'QUESTION', reason: 'Paused. The customer wrote something unclear, so it will not print until they answer.' };
  if (f.hold === 'person') return { verdict: 'pause', code: 'HELD', reason: 'Paused by a person. It will not print until someone resumes it.' };
  if (f.short > 0) return { verdict: 'pause', code: 'SHORT', reason: `Paused. ${f.short} more ${f.material} needed before this can print whole.` };
  if (f.busy) return { verdict: 'wait', code: 'BUSY', reason: f.uncertainBusy ? `Waiting for the press. ${f.busy} may still be using it; the reply is missing.` : `Waiting for the press. ${f.busy} is on it.` };
  if (f.arming) return { verdict: 'wait', code: 'BUSY', reason: `Waiting for the press. ${f.arming} is about to start.` };
  return { verdict: 'start', code: 'CLEAR', reason: 'Clear to print. No open question, enough material, and the press is free.' };
}

import type { Frame } from '../engine/live.ts';
import { dead, type Config, type Edit } from '../engine/operation.ts';

export const SAY: Readonly<Record<string, (ink: string) => string>> = { switch: (i) => `Switch to ${i} if that is still possible`, keep: () => 'Keep the original', stop: () => 'Stop. I want nothing printed', hold: () => 'Hold. No new batch', clarify: () => 'Unclear. Klərvoians will ask and change nothing' };

/** What Klərvoians understood, and what saying yes would really do to the job that is live now. */
export function Reading({ read, frame, config, onSend, onDrop }: { readonly read: Edit; readonly frame: Frame; readonly config: Config; readonly onSend: (e: Edit) => void; readonly onDrop: () => void }) {
  const job = frame.jobs.at(-1)!;
  const late = read.goal === 'switch' && frame.jobs.length > 1;
  const open = job.cancelAt === undefined && !dead(job);
  const ends = (read.goal === 'switch' && !late) || read.goal === 'stop';
  const choose = ends && open && config.cancel;
  const wary = read.cancel === false && read.goal !== 'stop';
  const note = late ? 'Klərvoians sends one replacement at most, and it has gone out. The ink can no longer change.'
    : ends && open && !config.cancel ? `${job.artwork} will not be cancelled, so it may still print.`
      : choose && job.state === 'queued' ? `The press has accepted ${job.artwork}. Unless it is cancelled, it will most likely print.` : '';
  return (
    <div className="reading" role="status"><p>Klərvoians read that as</p><b>{SAY[read.goal ?? 'clarify']!(read.artwork ?? '')}</b>{note && <small>{note}</small>}
      <div className="row">{choose ? <><button type="button" className={wary ? '' : 'primary'} onClick={() => onSend({ ...read, cancel: true })}>Cancel {job.artwork} if possible</button><button type="button" className={wary ? 'primary' : ''} onClick={() => onSend({ ...read, cancel: false })}>{read.goal === 'stop' ? `Leave ${job.artwork} alone` : `Only if ${job.artwork} cannot run`}</button></>
        : !late && <button type="button" className="primary" onClick={() => onSend(read)}>That’s right</button>}<button type="button" onClick={onDrop}>{late ? 'Close' : 'No'}</button></div></div>
  );
}

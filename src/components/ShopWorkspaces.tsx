import { formatClock } from '../engine/clock.ts';
import type { PressJob } from '../engine/simulate.ts';
import type { LogEntry } from '../engine/types.ts';

function jobStatus(job: PressJob, now: number) {
  if (job.cancelledAt !== null && job.cancelledAt <= now) return 'Cancelled';
  return job.pressStartsAt <= now ? 'Press started' : 'Queued';
}

export function PrintShop({ jobs, seen, now }: {
  readonly jobs: readonly PressJob[];
  readonly seen: readonly LogEntry[];
  readonly now: number;
}) {
  const current = jobs.filter((job) => job.queuedAt <= now);
  const published = seen.filter((entry) => entry.kind === 'shop_status' || entry.kind === 'cancel_ack' || entry.kind === 'cancel_refused');

  return (
    <section aria-labelledby="shop-title">
      <h2 id="shop-title">Print shop</h2>
      <p className="muted small">The shop sees its queue as it actually stands. The agent only sees the replies below as they arrive.</p>
      <dl className="summary-metrics" aria-label="Queue totals">
        <div><dt>Queued</dt><dd>{current.filter((job) => jobStatus(job, now) === 'Queued').length}</dd></div>
        <div><dt>On press</dt><dd>{current.filter((job) => jobStatus(job, now) === 'Press started').length}</dd></div>
        <div><dt>Cancelled</dt><dd>{current.filter((job) => jobStatus(job, now) === 'Cancelled').length}</dd></div>
      </dl>
      <h3>Jobs on the floor</h3>
      {current.length ? (
        <ul className="job-list" role="list">
          {current.map((job) => <li key={job.ref}><strong>{job.ref}</strong><span>80 {job.colour} posters</span><span>{jobStatus(job, now)}</span></li>)}
        </ul>
      ) : <p className="muted">No job has entered the shop queue by {formatClock(now)}.</p>}
      <p className="small muted">Shop replies received by the agent: {published.length}.</p>
    </section>
  );
}

export function PrintStaff({ jobs, now, assignments, onAssign }: {
  readonly jobs: readonly PressJob[];
  readonly now: number;
  readonly assignments: Readonly<Record<string, string>>;
  readonly onAssign: (ref: string, name: string) => void;
}) {
  const current = jobs.filter((job) => job.queuedAt <= now);
  return (
    <section aria-labelledby="staff-title">
      <h2 id="staff-title">Print staff</h2>
      <p className="muted small">Assign a simulated operator to active work. Assignments are for this replay and do not affect the agent’s decision.</p>
      {current.length ? (
        <ul className="job-list" role="list">
          {current.map((job) => (
            <li key={job.ref} className="staff-job">
              <div><strong>{job.ref} · 80 {job.colour} posters</strong><p className="small muted">{jobStatus(job, now)}</p></div>
              <label className="small">
                <span className="sr-only">Operator for {job.ref}</span>
                <select value={assignments[job.ref] ?? ''} disabled={jobStatus(job, now) === 'Cancelled'} onChange={(event) => onAssign(job.ref, event.target.value)}>
                  <option value="">Unassigned</option>
                  <option value="Sam">Sam · Press operator</option>
                  <option value="Alex">Alex · Press operator</option>
                </select>
              </label>
            </li>
          ))}
        </ul>
      ) : <p className="muted">There are no jobs to assign at this point in the replay.</p>}
    </section>
  );
}

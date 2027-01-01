import { armedLeft } from '../shop/plan.ts';
import { frameOf, runOf, stageOf } from '../shop/run.ts';
import type { Order } from '../shop/types.ts';
import { inkFill } from './fields.tsx';
import { Icon } from './Icon.tsx';
import { Sheet } from './Overlay.tsx';

/** When a live order's press reported the start, on this computer's clock. */
function liveStart(order: Order, now: number) {
  const run = runOf(order, now);
  const job = run && frameOf(run).jobs.find((j) => j.state === 'started');
  return job ? order.live!.sentAt + (job.asOf ?? 0) * 1000 : undefined;
}
/** Dummy cartridges: where they stand, and how much of each this job uses. */
const TANKS = [['Cyan', '#19c3e6', 82, 3], ['Magenta', '#e8409b', 64, 4], ['Yellow', '#f2d530', 91, 2], ['Black', '#8b9591', 47, 5]] as const;
const DRY = 3;
const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/**
 * The press as a printer would show it: warm up, feed, print sheet by sheet, dry, done. It is a simulation
 * for the demo: only the job's stage is real, the sheets, timer and ink follow from the time since it started.
 */
export function PrinterStatus({ order, now, onClose, onCancel, onChecked }: {
  readonly order: Order; readonly now: number; readonly onClose: () => void; readonly onCancel?: (() => void) | undefined; readonly onChecked?: (() => void) | undefined;
}) {
  const stage = stageOf(order, now);
  const warming = stage === 'queued' ? armedLeft(order, now) : undefined;
  const runs = Math.min(60, Math.max(15, order.quantity));
  const started = order.notes.findLast((n) => n.text.startsWith('Press started'))?.at ?? liveStart(order, now) ?? order.created; // Never `now`: the clock has to move.
  const elapsed = stage === 'printing' ? Math.max(0, Math.floor((now - started) / 1000)) : 0;
  const printed = stage === 'ready' || stage === 'collected';
  const done = printed ? 1 : Math.min(1, elapsed / runs);
  const sheets = Math.round(done * order.quantity);
  const phase = warming !== undefined ? 'Warming up' : stage === 'printing' ? (elapsed < 2 ? 'Feeding paper' : done < 1 ? 'Printing' : elapsed < runs + DRY ? 'Drying' : 'Finished, check the prints')
    : printed ? 'Job complete' : stage === 'cancelled' ? 'Cancelled, nothing printed' : 'Idle';
  const moving = stage === 'printing' && done < 1;
  const time = warming !== undefined ? `starts in ${clock(warming)}` : stage === 'printing' && done < 1 ? `${clock(runs - elapsed)} left` : clock(printed ? runs : Math.min(elapsed, runs));
  return (
    <Sheet title="Printer status" icon="press" onClose={onClose} note={`${order.id}, ${order.label}. Simulated printer.`}>
      <div className="printer" data-moving={moving || undefined}>
        <div className="printer-art" aria-hidden="true"><i className="printer-in" /><div className="printer-body"><b /><span /></div><div className="printer-out"><i style={inkFill(order.ink)} /></div></div>
        <div className="printer-read"><b aria-live="polite">{phase}</b><span className="mono">{time}</span></div>
        <progress max={1} value={done} aria-label="Job progress" />
        <dl className="printer-facts"><div><dt>Sheets</dt><dd>{sheets} of {order.quantity}</dd></div><div><dt>Ink</dt><dd>{order.ink}</dd></div><div><dt>Paper tray</dt><dd>{Math.max(0, 250 - sheets)} left</dd></div></dl>
        <ul className="tanks" role="list" aria-label="Ink levels">{TANKS.map(([name, colour, full, use]) => { const level = Math.round(full - use * done); return <li key={name}><span><i style={{ height: `${level}%`, background: colour }} /></span><b>{level}%</b><small>{name}</small></li>; })}</ul>
        <div className="row">
          {warming !== undefined && onCancel && <button type="button" onClick={onCancel}><Icon name="close" /> Cancel print</button>}
          {stage === 'printing' && done >= 1 && onChecked && <button type="button" className="primary" onClick={onChecked}><Icon name="check" /> Printed and checked</button>}
          <button type="button" className="quiet" onClick={onClose}>{stage === 'printing' ? 'Keep printing in the background' : 'Close'}</button>
        </div>
      </div>
    </Sheet>
  );
}

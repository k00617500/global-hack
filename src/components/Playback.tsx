import { formatClock } from '../engine/clock.ts';

interface Props {
  readonly now: number;
  readonly start: number;
  readonly end: number;
  readonly closeAt: number;
  readonly running: boolean;
  readonly eventTimes: readonly number[];
  readonly onToggle: () => void;
  readonly onSeek: (value: number) => void;
}

export function Playback({ now, start, end, closeAt, running, eventTimes, onToggle, onSeek }: Props) {
  const previous = [...eventTimes].reverse().find((t) => t < now);
  const next = eventTimes.find((t) => t > now);
  const left = closeAt - now;

  return (
    <section className="playback" aria-label="Simulation clock">
      <div className="clock-row">
        <p className="clock mono">{formatClock(now)}</p>
        <p className="muted small">{left > 0 ? `${left} s until the queue closes` : 'The queue is closed'}</p>
        <div className="clock-buttons">
          <button type="button" className="primary" onClick={onToggle}>
            {running ? 'Pause' : 'Run'}
          </button>
          <button type="button" onClick={() => onSeek(previous ?? start)} disabled={now <= start}>
            Previous event
          </button>
          <button type="button" onClick={() => onSeek(next ?? end)} disabled={now >= end}>
            Next event
          </button>
        </div>
      </div>
      <input
        type="range"
        min={start}
        max={end}
        value={now}
        aria-label="Time"
        aria-valuetext={formatClock(now)}
        onChange={(event) => onSeek(Number(event.target.value))}
      />
      <div className="range-ends small muted mono">
        <span>{formatClock(start)}</span>
        <span>{formatClock(end)}</span>
      </div>
    </section>
  );
}

import { formatClock } from '../engine/clock.ts';
import { Icon } from '../ui/Icon.tsx';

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
    <section className="panel playback" aria-labelledby="clock-title">
      <h2 id="clock-title">Simulation clock</h2>
      <div className="clock-row">
        <p className="clock mono">{formatClock(now)}</p>
        <p className="muted small">{left > 0 ? `${left} s until the queue closes` : 'The queue is closed'}</p>
      </div>
      <input
        type="range"
        min={start}
        max={end}
        value={now}
        aria-label="Replay time"
        aria-valuetext={formatClock(now)}
        onChange={(event) => onSeek(Number(event.target.value))}
      />
      <div className="range-ends small muted mono">
        <span>{formatClock(start)} · Order sent</span>
        <span>{formatClock(end)} · Replay ends</span>
      </div>
      <div className="clock-buttons">
        <button type="button" className="primary" onClick={onToggle}>
          <Icon name={running ? 'pause' : 'play'} /> {running ? 'Pause' : now >= end ? 'Replay' : 'Play'}
        </button>
        <button type="button" onClick={() => onSeek(previous ?? start)} disabled={now <= start}>
          Previous<span className="event-word"> event</span>
        </button>
        <button type="button" onClick={() => onSeek(next ?? end)} disabled={now >= end}>
          Next<span className="event-word"> event</span>
        </button>
      </div>
    </section>
  );
}

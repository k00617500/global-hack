import { formatClock } from '../engine/clock.ts';
import type { LogLine } from '../engine/describe.ts';

export function MessageLog({ lines }: { readonly lines: readonly LogLine[] }) {
  return (
    <section aria-labelledby="log-title">
      <h2 id="log-title">Evidence log</h2>
      <p className="small muted">Events appear in arrival order. The agent checks when each shop reply was true before using it.</p>
      <ol className="evidence-list" role="list">
        {lines.map((line, index) => (
          <li key={`${line.at}-${index}`} className={`tone-${line.tone}`}>
            <time className="mono small muted" dateTime={formatClock(line.at)}>{formatClock(line.at)}</time>
            <div>
              <p><strong>{line.source}</strong></p>
              <p>{line.text}</p>
              {line.note && <p className="small note">{line.note}</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

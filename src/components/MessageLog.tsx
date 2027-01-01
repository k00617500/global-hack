import { formatClock } from '../engine/clock.ts';
import type { LogLine } from '../engine/describe.ts';

export function MessageLog({ lines }: { readonly lines: readonly LogLine[] }) {
  return (
    <section aria-labelledby="log-title">
      <h2 id="log-title">Message log</h2>
      <p className="small muted">In the order the agent saw them. Shop replies are judged by their own time, not by arrival.</p>
      <div className="table-scroll">
        <table className="log">
          <thead>
            <tr>
              <th scope="col">Seen</th>
              <th scope="col">From</th>
              <th scope="col">Message</th>
              <th scope="col">Treatment</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, index) => (
              <tr key={`${line.at}-${index}`} className={`tone-${line.tone}`}>
                <td className="mono">{formatClock(line.at)}</td>
                <td>{line.source}</td>
                <td>{line.text}</td>
                <td className="note">{line.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

import { memo } from 'react';
import { compare, doesWorse, finalGoal, PRODUCER_REPLY_SECONDS, scorecard } from '../engine/score.ts';
import type { SimulationOptions, World } from '../engine/simulate.ts';

interface Props {
  readonly world: World;
  readonly allWorlds: readonly World[];
  readonly briefWorlds: readonly World[];
  readonly options: SimulationOptions;
}

function ComparisonTables({ world, allWorlds, briefWorlds, options }: Props) {
  const rows = compare(world, options);
  const totals = scorecard(briefWorlds, options);
  const everywhere = scorecard(allWorlds, options);
  const worse = doesWorse(world, options);
  const stop = finalGoal(options.instructions) === 'stop';

  return (
    <section aria-labelledby="compare-title">
      <h2 id="compare-title">Compared with two simpler agents</h2>
      <p className="small muted">
        Each agent faces the same shop and the same message. When an agent asks whether to go ahead with navy, the
        producer says yes after {PRODUCER_REPLY_SECONDS} seconds (an assumption), unless they have sent something else
        meanwhile. A question about an unclear message gets no scripted answer: send a second message to answer it.
      </p>

      <h3>This run: {world.label}</h3>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Agent</th>
              <th scope="col">Prints</th>
              <th scope="col">Batches</th>
              <th scope="col">Questions asked</th>
              <th scope="col">Learned R17’s fate</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ id, label, outcome }) => (
              <tr key={id}>
                <th scope="row">{label}</th>
                <td>{outcome.colours.join(' and ') || 'nothing'}</td>
                <td className="mono">
                  {outcome.batches}
                  {outcome.batches > 1 ? ' (paid twice)' : ''}
                </td>
                <td className="mono">{outcome.interruptions}</td>
                <td>{outcome.unresolved ? 'No' : 'Yes'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {worse && (
        <p className="warning">
          Recovery Agent does worse here: it ends with no posters and a simpler agent does not.
        </p>
      )}

      <h3>Across the brief’s three cases (started, queued, never queued)</h3>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Agent</th>
              <th scope="col">Duplicate batches</th>
              <th scope="col">{stop ? 'Printed after Stop' : 'No posters'}</th>
              <th scope="col">Navy missed</th>
              <th scope="col">Interruptions</th>
            </tr>
          </thead>
          <tbody>
            {totals.map(({ id, label, totals: t }) => (
              <tr key={id}>
                <th scope="row">{label}</th>
                <td className="mono">{t.duplicates}</td>
                <td className="mono">{stop ? t.printedAfterStop : t.noPosters}</td>
                <td className="mono">{t.navyMissed}</td>
                <td className="mono">{t.interruptions}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">
        With the two harder cases added (cancel loses, shop silent), duplicate batches and{' '}
        {stop ? 'runs that printed after Stop' : 'runs with no posters'}:{' '}
        {everywhere
          .map(({ label, totals: t }) => `${label} ${t.duplicates} and ${stop ? t.printedAfterStop : t.noPosters}`)
          .join('; ')}
        .
      </p>
    </section>
  );
}

/** Many simulations: skip them while only the clock moves. */
export const Comparison = memo(ComparisonTables);

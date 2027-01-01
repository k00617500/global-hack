import { memo } from 'react';
import { compare, finalGoal, PRODUCER_REPLY_SECONDS, scorecard } from '../engine/score.ts';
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
  const stop = finalGoal(options.instructions) === 'stop';
  const recovery = rows.find((row) => row.id === 'recovery')?.outcome;
  const worse = !stop && recovery?.batches === 0 && rows.some((row) => row.outcome.batches === 1);

  return (
    <section aria-labelledby="compare-title">
      <h2 id="compare-title">Outcome analytics</h2>
      <p className="small muted">End of run · {world.label} · Results include scheduled events after the replay cursor.</p>
      {recovery && (
        <dl className="summary-metrics" aria-label="Klərvoians outcome">
          <div><dt>Batches printed</dt><dd>{recovery.batches}</dd></div>
          <div><dt>Poster colour</dt><dd>{recovery.colours.join(' + ') || 'None'}</dd></div>
          <div><dt>Questions asked</dt><dd>{recovery.interruptions}</dd></div>
        </dl>
      )}
      <p className="small muted">
        Each agent faces the same shop and the same message. When an agent asks whether to go ahead with navy, the
        producer says yes after {PRODUCER_REPLY_SECONDS} seconds (an assumption), unless they have sent something else
        meanwhile. A question about an unclear message gets no scripted answer: send a second message to answer it.
      </p>

      <h3>Compare this run</h3>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Outcomes for all agents">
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
              <tr key={id} data-recovery={id === 'recovery' || undefined}>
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
          Klərvoians ends with no posters in this scenario. A comparison agent still prints one batch.
        </p>
      )}

      <h3>Across the brief’s three cases (started, queued, never queued)</h3>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Totals across the three brief scenarios">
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
              <tr key={id} data-recovery={id === 'recovery' || undefined}>
                <th scope="row">{label}</th>
                <td className="mono"><meter aria-label={`${label}: ${t.duplicates} of ${briefWorlds.length} runs printed duplicates`} min={0} max={briefWorlds.length} value={t.duplicates} /> {t.duplicates}</td>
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

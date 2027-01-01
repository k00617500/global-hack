import type { World } from '../engine/simulate.ts';

interface Props {
  readonly worlds: readonly World[];
  readonly selected: World;
  readonly onSelect: (id: string) => void;
}

export function ScenarioPicker({ worlds, selected, onSelect }: Props) {
  return (
    <section className="panel scenario-panel" aria-labelledby="scenario-title">
      <h2 id="scenario-title">Shop scenario</h2>
      <select className="scenario-select" aria-labelledby="scenario-title" value={selected.id} onChange={(event) => onSelect(event.target.value)}>
        {worlds.map((world) => <option key={world.id} value={world.id}>{world.label}</option>)}
      </select>
      <fieldset className="scenarios">
        <legend className="small muted">Choose what happens at the shop. The agent only sees the replies.</legend>
        <div className="segments">
        {worlds.map((world) => (
          <label key={world.id} className="segment">
            <input
              type="radio"
              name="scenario"
              value={world.id}
              checked={world.id === selected.id}
              onChange={() => onSelect(world.id)}
            />
            <span>{world.label}</span>
          </label>
        ))}
        </div>
      </fieldset>
      <p className="small muted" aria-live="polite">{selected.summary}</p>
    </section>
  );
}

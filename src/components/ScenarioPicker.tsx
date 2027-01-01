import type { World } from '../engine/simulate.ts';

interface Props {
  readonly worlds: readonly World[];
  readonly selected: World;
  readonly onSelect: (id: string) => void;
}

export function ScenarioPicker({ worlds, selected, onSelect }: Props) {
  return (
    <fieldset className="scenarios">
      <legend className="small muted">What is really happening at the shop (the agent does not know)</legend>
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
      <p className="muted">{selected.summary}</p>
    </fieldset>
  );
}

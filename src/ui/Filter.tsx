import { useState } from 'react';
import { Segments, TextField } from './fields.tsx';

/** A view setting that each person keeps for themselves on this device. */
export function useRemembered<T extends string>(owner: string, name: string, initial: T, allowed?: readonly T[]): [T, (next: T) => void] {
  const key = `latch.filter.${owner}.${name}`;
  const read = () => {
    try {
      const saved = localStorage.getItem(key) as T | null;
      return saved !== null && (!allowed || allowed.includes(saved)) ? saved : initial;
    } catch { return initial; }
  };
  const [state, setState] = useState(() => ({ key, value: read() }));
  const value = state.key === key ? state.value : read();
  const set = (next: T) => { setState({ key, value: next }); try { localStorage.setItem(key, next); } catch { /* kept for this visit only */ } };
  return [value, set];
}

const matches = (find: string, text: string) => text.toLowerCase().includes(find.trim().toLowerCase());
/** The chips and the search box over a list, remembered for the person looking. */
export function useFilter<T extends string>(owner: string, name: string, options: readonly (readonly [T, string])[] = []) {
  const [show, setShow] = useRemembered<T>(owner, name, (options[0]?.[0] ?? '') as T, options.map((o) => o[0]));
  const [find, setFind] = useRemembered<string>(owner, `${name}.find`, '');
  const bar = (
    <div className="tools" data-in>
      {options.length > 0 && <Segments label="Show" value={show} options={options.map(([value, label]) => ({ value, label }))} onChange={setShow} />}
      <TextField label="Find" value={find} onChange={setFind} />
    </div>
  );
  return { show, bar, matches: (text: string) => matches(find, text) };
}

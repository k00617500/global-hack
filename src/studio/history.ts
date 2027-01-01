import { useCallback, useState } from 'react';
import type { Scene } from './scene.ts';

interface Steps { readonly past: readonly Scene[]; readonly now: Scene; readonly next: readonly Scene[]; readonly tag: string }
/** Undo and redo. Changes that share a tag, such as one drag, count as one step. */
export function useSteps(first: () => Scene) {
  const [s, set] = useState<Steps>(() => ({ past: [], now: first(), next: [], tag: '' }));
  const edit = useCallback((f: (s: Scene) => Scene, tag = '') => set((h) => {
    const now = f(h.now);
    if (now === h.now) return h;
    return { past: tag && tag === h.tag ? h.past : [...h.past.slice(-60), h.now], now, next: [], tag };
  }), []);
  /** Ends a run of joined changes. */
  const rest = useCallback(() => set((h) => (h.tag ? { ...h, tag: '' } : h)), []);
  const undo = useCallback(() => set((h) => (h.past.length ? { past: h.past.slice(0, -1), now: h.past.at(-1)!, next: [h.now, ...h.next], tag: '' } : h)), []);
  const redo = useCallback(() => set((h) => (h.next.length ? { past: [...h.past, h.now], now: h.next[0]!, next: h.next.slice(1), tag: '' } : h)), []);
  return { scene: s.now, edit, rest, undo, redo, canUndo: s.past.length > 0, canRedo: s.next.length > 0 };
}

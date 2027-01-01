import { createContext, useContext } from 'react';
import type { View } from '../shop/assist.ts';
import type { Db, Person, Role } from '../shop/types.ts';
import type { IconName } from '../ui/Icon.tsx';

export interface Place { readonly view: View; readonly arg?: string | undefined }
export interface Desk { readonly me: Person; readonly db: Db; readonly place: Place; readonly go: (view: View, arg?: string) => void; readonly leave: () => void; readonly framed: boolean }
export const DeskContext = createContext<Desk | null>(null);
export function useDesk(): Desk {
  const desk = useContext(DeskContext);
  if (!desk) throw new Error('This panel needs a signed-in person.');
  return desk;
}
export const TITLES: Readonly<Record<View, readonly [string, IconName]>> = {
  home: ['Today', 'home'], new: ['New order', 'plus'], orders: ['Orders', 'box'], order: ['Order', 'box'], designs: ['Designs', 'art'], messages: ['Messages', 'chat'],
  till: ['Till', 'till'], stock: ['Stock', 'stock'], plan: ['Plan', 'plan'], latch: ['Latch', 'spark'],
};
const MODULES: Readonly<Record<Role, readonly View[]>> = {
  customer: ['home', 'new', 'orders', 'designs', 'messages'],
  shop: ['home', 'orders', 'till', 'stock', 'plan', 'messages'],
  staff: ['home', 'orders', 'plan', 'stock', 'messages'],
};
const FIRST: Readonly<Record<string, View>> = { design: 'designs', talk: 'messages', money: 'home', stock: 'stock', counter: 'till', press: 'home', plan: 'plan' };
/** The answer given at setup moves that module up, right after Today. */
export function modulesFor(me: Person): readonly View[] {
  const all = MODULES[me.role];
  const first = FIRST[me.prefs.focus];
  return first && first !== 'home' && all.includes(first) ? ['home', first, ...all.filter((v) => v !== 'home' && v !== first)] : all;
}
export const canOpen = (me: Person, view: View) => view === 'order' || view === 'latch' || MODULES[me.role].includes(view);

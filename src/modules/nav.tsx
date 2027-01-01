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
  home: ['Overview', 'home'], inbox: ['Notifications', 'bell'], flow: ['How it works', 'flow'], new: ['New order', 'plus'], orders: ['All orders', 'box'], order: ['Order', 'box'], designs: ['My designs', 'art'], studio: ['Studio', 'wand'],
  messages: ['Messages', 'chat'], till: ['Till', 'till'], products: ['Products', 'products'], stock: ['Inventory', 'stock'], plan: ['Press plan', 'plan'], progress: ['Results', 'progress'], decide: ['Decisions', 'idea'], learning: ['What it learned', 'lab'],
  research: ['Research', 'book'], settings: ['Settings', 'settings'], latch: ['Ask Latch', 'spark'],
};
export const ROLE_NAMES: Readonly<Record<Role, string>> = { customer: 'Customer', shop: 'Shop owner', staff: 'Press operator' };
export interface Area { readonly id: string; readonly name: string; readonly icon: IconName; readonly tone: string; readonly views: readonly View[] }
const today = { id: 'today', name: 'Today', icon: 'home', tone: 'apple', views: ['home', 'inbox', 'flow'] } as const satisfies Area;
const progress = { id: 'progress', name: 'Progress', icon: 'progress', tone: 'violet', views: ['progress', 'decide', 'learning', 'research'] } as const satisfies Area;
const AREAS: Readonly<Record<Role, readonly Area[]>> = {
  customer: [today, { id: 'orders', name: 'Orders', icon: 'box', tone: 'blue', views: ['orders', 'new', 'messages'] }, { id: 'designs', name: 'Designs', icon: 'art', tone: 'teal', views: ['designs', 'studio'] }, progress],
  shop: [today, { id: 'orders', name: 'Orders', icon: 'box', tone: 'blue', views: ['orders', 'plan', 'messages'] }, { id: 'shop', name: 'Shop', icon: 'till', tone: 'teal', views: ['till', 'products', 'stock'] }, progress],
  staff: [today, { id: 'press', name: 'Press', icon: 'press', tone: 'blue', views: ['plan', 'orders', 'messages'] }, { id: 'stock', name: 'Inventory', icon: 'stock', tone: 'teal', views: ['stock'] }, progress],
};
/** The answer given at setup moves that area up, right after Today. */
const FIRST: Readonly<Record<string, string>> = { design: 'designs', talk: 'orders', stock: 'shop', counter: 'shop', press: 'press', plan: 'orders' };
export function areasFor(me: Person): readonly Area[] {
  const all = AREAS[me.role];
  const first = all.find((a) => a.id === FIRST[me.prefs.focus]);
  return first ? [all[0]!, first, ...all.slice(1).filter((a) => a !== first)] : all;
}
export const modulesFor = (me: Person): readonly View[] => areasFor(me).flatMap((a) => a.views);
export const areaOf = (me: Person, view: View) => { const v = view === 'order' ? 'orders' : view; return areasFor(me).find((a) => a.views.includes(v)); };
export const canOpen = (me: Person, view: View) => view === 'order' || view === 'latch' || view === 'settings' || modulesFor(me).includes(view);

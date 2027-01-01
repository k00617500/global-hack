import type { Db, Order, Person } from './types.ts';

/** Customers see their own orders, the press sees its own jobs and anything unclaimed, the shop sees all. */
export const ordersFor = (db: Db, me: Pick<Person, 'id' | 'role'>): readonly Order[] => db.orders.filter((o) =>
  me.role === 'shop' || (me.role === 'customer' ? o.customer === me.id : !o.staff || o.staff === me.id));
export const canSee = (me: Person, order: Order) => me.role === 'shop' || (me.role === 'customer' ? order.customer === me.id : !order.staff || order.staff === me.id);
export const nameOf = (db: Db, id: string) => db.people.find((p) => p.id === id)?.name ?? (id === 'walk-in' ? 'Walk-in' : id === 'latch' ? 'Klərvoians' : 'Someone');
/** Talk is private to the people on the order. The floor channel is for the team. */
export const threadsFor = (db: Db, me: Person) => [
  ...(me.role === 'customer' ? [] : ['floor']),
  ...ordersFor(db, me).filter((o) => o.customer !== 'walk-in').map((o) => o.id),
];

export const clockText = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
export function when(due: number, now: number): string {
  const h = (due - now) / 3_600_000;
  const size = Math.abs(h) < 1 ? `${Math.max(1, Math.round(Math.abs(h) * 60))} min` : Math.abs(h) < 48 ? `${Math.round(Math.abs(h))} h` : `${Math.round(Math.abs(h) / 24)} days`;
  return h < 0 ? `${size} ago` : `in ${size}`;
}
export const timeOf = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
export const dayOf = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
/** Which side of the counter wrote a message. */
export const chatSides = (orders: readonly Order[], m: { readonly thread: string; readonly from: string }) => ({ customer: orders.find((o) => o.id === m.thread)?.customer === m.from });

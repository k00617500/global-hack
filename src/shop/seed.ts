import { INK_NAMES, productOf, quote } from './catalog.ts';
import type { Db, Order, Person, Shape, Stage } from './types.ts';

export const DAY = 86_400_000;

/** Mulberry32. The same seed always builds the same shop. */
export function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PastOrder {
  readonly day: number;
  readonly hour: number;
  readonly product: Shape;
  readonly ink: string;
  readonly quantity: number;
  readonly total: number;
  /** Seconds from the shop accepting the order to the press starting, or to it being cancelled. */
  readonly wait: number;
  readonly started: boolean;
  readonly late: boolean;
}

const WEEK = [0.45, 0.95, 1.05, 1.1, 1.25, 1.5, 0.8];
const MIX: readonly (readonly [Shape, number])[] = [
  ['poster', 0.26], ['tee', 0.2], ['sticker', 0.16], ['tote', 0.11], ['cards', 0.1], ['mug', 0.08], ['box', 0.06], ['banner', 0.03],
];
function pick<T>(r: number, options: readonly (readonly [T, number])[]): T {
  let left = r;
  for (const [value, weight] of options) {
    left -= weight;
    if (left <= 0) return value;
  }
  return options[0]![0];
}

export const midnight = (now: number) => new Date(now).setHours(0, 0, 0, 0);

/** 120 days of invented trade with a weekly rhythm, slow growth and noise. */
export function history(today: number, days = 120): readonly PastOrder[] {
  const r = random(20270101);
  const out: PastOrder[] = [];
  for (let day = -days; day < 0; day++) {
    const weekday = new Date(today + day * DAY + DAY / 2).getDay();
    const level = (6 + ((day + days) / days) * 3.2) * WEEK[weekday]!;
    const count = Math.max(1, Math.round(level + (r() + r() + r() - 1.5) * 2.4));
    for (let i = 0; i < count; i++) {
      const product = productOf(pick(r(), MIX));
      const quantity = product.min + product.step * Math.floor(r() * r() * 14);
      const started = r() > 0.12;
      const wait = Math.round(Math.exp(4.75 + (r() + r() + r() + r() - 2) * 0.95) * (started ? 1 : 0.7));
      out.push({
        day, product: product.id, quantity, started, wait,
        hour: 8 + Math.floor((r() + r()) * 5),
        ink: INK_NAMES[Math.floor(r() * r() * INK_NAMES.length)]!,
        total: started ? quote(product, quantity).total : 0,
        late: r() < 0.07,
      });
    }
  }
  return out;
}

const person = (id: string, name: string, role: Person['role'], tint: number, focus: string): Person =>
  ({ id, name, role, tint, demo: true, prefs: { focus, pace: 'act', ai: true } });
export const DEMO_PEOPLE: readonly Person[] = [
  person('demo-mara', 'Mara Quill', 'customer', 0, 'track'),
  person('demo-oskar', 'Oskar Lind', 'customer', 5, 'design'),
  person('demo-ines', 'Ines Valverde', 'shop', 3, 'money'),
  person('demo-theo', 'Theo Park', 'staff', 7, 'press'),
  person('demo-juno', 'Juno Adeyemi', 'staff', 4, 'press'),
];

const ROWS: readonly (readonly [string, Shape, string, number, string, Stage, number, number, string?])[] = [
  ['demo-mara', 'poster', 'Night Market posters', 80, 'Coral', 'printing', -5, 3, 'demo-theo'],
  ['demo-mara', 'tote', 'Volunteer totes', 60, 'Forest', 'queued', -4, 26, 'demo-juno'],
  ['demo-mara', 'sticker', 'Gate passes', 200, 'Lime', 'ready', -28, -1, 'demo-theo'],
  ['demo-mara', 'tee', 'Crew shirts', 36, 'Navy', 'collected', -96, -40, 'demo-juno'],
  ['demo-mara', 'banner', 'Stage banner', 2, 'Violet', 'collected', -190, -140, 'demo-theo'],
  ['demo-oskar', 'mug', 'Roastery mugs', 48, 'Gold', 'queued', -3, 30, 'demo-theo'],
  ['demo-oskar', 'box', 'Bean gift boxes', 120, 'Graphite', 'queued', -2, 8, 'demo-juno'],
  ['demo-oskar', 'cards', 'Loyalty cards', 50, 'Cream', 'ready', -30, -2, 'demo-juno'],
  ['walk-in', 'cards', 'Studio cards', 20, 'Forest', 'queued', -1.5, 5, 'demo-theo'],
  ['walk-in', 'poster', 'Lost cat posters', 30, 'Graphite', 'queued', -1, 1.6, 'demo-juno'],
  ['walk-in', 'tee', 'Team jerseys', 24, 'Gold', 'queued', -0.5, 12, 'demo-theo'],
];

export function seed(now: number): Db {
  const hour = 3_600_000;
  const orders: Order[] = ROWS.map(([customer, product, label, quantity, ink, stage, made, due, staff], i) => ({
    id: `LT-${10401 + i}`, customer, product, label, quantity, ink, stage,
    total: quote(productOf(product), quantity).total, paid: stage !== 'queued' || customer === 'walk-in',
    created: now + made * hour, due: now + due * hour, ...(staff ? { staff } : {}),
    notes: [{ at: now + made * hour, text: 'Order placed' }],
  }));
  return {
    version: 1, next: 10401 + ROWS.length, people: DEMO_PEOPLE, orders, designs: [],
    stock: [
      { id: 'paper', name: 'A2 silk paper', unit: 'sheets', on: 820, cost: 0.42, lead: 4 },
      { id: 'tee', name: 'Blank T-shirts', unit: 'pieces', on: 96, cost: 3.9, lead: 7 },
      { id: 'tote', name: 'Canvas totes', unit: 'pieces', on: 410, cost: 2.4, lead: 9 },
      { id: 'mug', name: 'White mugs', unit: 'pieces', on: 168, cost: 2.1, lead: 6 },
      { id: 'vinyl', name: 'Sticker vinyl', unit: 'sheets', on: 340, cost: 0.55, lead: 3 },
      { id: 'card', name: '600 gsm card', unit: 'sheets', on: 52, cost: 0.8, lead: 4 },
      { id: 'mesh', name: 'PVC mesh', unit: 'panels', on: 9, cost: 11, lead: 8 },
      { id: 'carton', name: 'Folding cartons', unit: 'flats', on: 620, cost: 0.95, lead: 5 },
    ],
    messages: [
      { id: 'm1', thread: 'LT-10401', from: 'demo-mara', text: 'Could the coral lean a bit warmer than last time?', at: now - 4 * hour },
      { id: 'm2', thread: 'LT-10401', from: 'demo-theo', text: 'Yes. I pulled a proof on the same stock and it matches the sample you liked.', at: now - 3.6 * hour },
      { id: 'm3', thread: 'LT-10407', from: 'demo-oskar', text: 'We open at six tomorrow, so the boxes matter more than the mugs.', at: now - 1.5 * hour },
      { id: 'm4', thread: 'floor', from: 'demo-ines', text: 'T-shirt blanks are low. Hold the big tee jobs until the delivery lands.', at: now - 2 * hour },
      { id: 'm5', thread: 'floor', from: 'demo-juno', text: 'Press two is clean and ready for the dark inks.', at: now - hour },
    ],
  };
}

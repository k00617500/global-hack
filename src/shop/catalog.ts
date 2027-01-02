import type { Order, Product, Shape, ShopInfo, Stage } from './types.ts';

/** The products a new shop starts with. */
const START: readonly (Omit<Product, 'shape' | 'setup'> & { readonly id: Shape })[] = [
  { id: 'poster', name: 'Poster', note: 'A2, 170 gsm silk', price: 3, min: 10, step: 10, pace: 14, stock: 'paper', yield: 1, inches: 16.5 },
  { id: 'tee', name: 'T-shirt', note: 'Cotton, screen print', price: 11, min: 6, step: 6, pace: 48, stock: 'tee', yield: 1, inches: 11 },
  { id: 'tote', name: 'Tote bag', note: '10 oz canvas', price: 7.5, min: 10, step: 10, pace: 40, stock: 'tote', yield: 1, inches: 10 },
  { id: 'mug', name: 'Mug', note: '330 ml, wrap print', price: 8, min: 6, step: 6, pace: 62, stock: 'mug', yield: 1, inches: 8 },
  { id: 'sticker', name: 'Sticker sheet', note: 'Weatherproof vinyl', price: 2.2, min: 25, step: 25, pace: 11, stock: 'vinyl', yield: 2, inches: 5.8 },
  { id: 'cards', name: 'Business cards', note: '600 gsm, per 10', price: 4, min: 10, step: 10, pace: 9, stock: 'card', yield: 2, inches: 3.5 },
  { id: 'banner', name: 'Banner', note: '2 m PVC mesh', price: 38, min: 1, step: 1, pace: 260, stock: 'mesh', yield: 1, inches: 78 },
  { id: 'box', name: 'Gift box', note: 'Folding carton', price: 4.6, min: 20, step: 20, pace: 26, stock: 'carton', yield: 1, inches: 8 },
];
export const PRODUCTS: readonly (Product & { readonly id: Shape })[] = START.map((p) => ({ ...p, shape: p.id, setup: 12 }));
/** The printable area of each product, in drawing units. The mockups draw their artwork at this shape. */
export const AREAS: Readonly<Record<Shape, readonly [number, number]>> = {
  poster: [724, 1024], tee: [700, 800], tote: [700, 700], mug: [1280, 500], sticker: [724, 1024], cards: [1050, 600], banner: [1400, 520], box: [800, 800],
};
export const SHAPES = Object.keys(AREAS) as Shape[];
export const SHOP: ShopInfo = { name: 'Klərvoians Print Shop', address: '', auto: true };

// What this shop sells now. The store keeps it in step with the saved shop.
let shelf: readonly Product[] = PRODUCTS;
export const setProducts = (next: readonly Product[] | undefined) => { shelf = next?.length ? next : PRODUCTS; };
export const products = () => shelf;
export const onSale = () => shelf.filter((p) => !p.hidden);
export const productOf = (id: string): Product => shelf.find((p) => p.id === id) ?? basicOf(id);
/** The starting version, whatever the owner has changed since. The demo history was sold at these prices. */
export const basicOf = (id: string): Product => PRODUCTS.find((p) => p.id === id) ?? (id.startsWith(CUSTOM) ? customOf(id.slice(CUSTOM.length)) : PRODUCTS[0]!);

/** Anything the samples do not cover. The name lives in the id, so every screen can rebuild the item without storing it. */
export const CUSTOM = 'custom:';
/** The nearest mockup to draw a custom item on. It is only a preview. */
const LOOKS: readonly (readonly [RegExp, Shape])[] = [
  [/shirt|hoodie|jersey|jacket|uniform|apron|vest|\bcaps?\b/i, 'tee'], [/bag|pouch|backpack/i, 'tote'], [/mug|cup|tumbler|bottle|flask/i, 'mug'],
  [/sticker|label|decal|patch|magnet|badge|\bpins?\b/i, 'sticker'], [/card|ticket|\btags?\b|voucher|certificate/i, 'cards'],
  [/poster|flyer|leaflet|brochure|menu|calendar|invitation|book/i, 'poster'], [/banner|flag|tarp|\bsigns?\b|lanyard|ribbon|strap|wristband/i, 'banner'],
];
/** A typed item name made safe to keep and show, or nothing if it is not a name. At most 24 characters, as a ticket link holds. */
export function itemName(text: string): string | undefined {
  const words = text.replace(/[^\p{L}\p{N} &'+-]/gu, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^((a|an|some|my|the|one|two|three|four|five|six|seven|eight|nine|ten)\s+|\d+\s+(x\s+)?)+/i, '').slice(0, 24).replace(/[\uD800-\uDBFF]$/, '').trim();
  return /\p{L}{2}/u.test(words) && words.split(' ').length <= 4 ? words[0]!.toUpperCase() + words.slice(1) : undefined;
}
/** Other words for the samples. Each matches the whole name, so a "paper bag" stays a paper bag. */
const ALIASES: readonly (readonly [RegExp, string])[] = [
  [/^posters?$/, 'poster'], [/^(t[- ]?shirts?|shirts?|tees?)$/, 'tee'], [/^(tote( bag)?s?|bags?)$/, 'tote'], [/^mugs?$/, 'mug'],
  [/^sticker( sheet)?s?$/, 'sticker'], [/^(business )?cards?$/, 'cards'], [/^banners?$/, 'banner'], [/^(gift )?box(es)?$/, 'box'],
];
/** What typed words mean: a product on sale, at its own price and stock, otherwise the custom item they named. */
export function itemId(text: string): string | undefined {
  const name = itemName(text.slice(0, 80).replace(/\s+(please|pls)\W*$/i, ''));
  if (!name) return undefined;
  const said = name.toLowerCase();
  const sold = onSale();
  const own = sold.find((p) => [p.name, `${p.name}s`, `${p.name}es`].some((n) => n.toLowerCase() === said));
  const alias = ALIASES.find(([pattern]) => pattern.test(said))?.[1];
  return own?.id ?? sold.find((p) => p.id === alias)?.id ?? CUSTOM + name;
}
function customOf(name: string): Product {
  const safe = itemName(name) ?? 'Custom item';
  return {
    id: CUSTOM + safe, shape: LOOKS.find(([pattern]) => pattern.test(safe))?.[1] ?? 'box', name: safe, note: 'Made to order. Estimated price; the preview shows a similar shape.',
    price: 5, setup: 12, min: 10, step: 10, pace: 30, stock: '', yield: 1, inches: 8,
  };
}

/** Each ink prints as a blend between two drums, so every colour is a gradient. */
export const INKS: Readonly<Record<string, readonly [string, string, string]>> = {
  Teal: ['#063f46', '#13cdb4', '#c4ffe9'],
  Navy: ['#0a1038', '#2a49d8', '#8fc4ff'],
  Red: ['#5c0a1c', '#ff4a3d', '#ffc39a'],
  Lime: ['#1d4a14', '#a6e22b', '#f4ffb0'],
  Violet: ['#26104f', '#8b5cf6', '#f0c8ff'],
  Coral: ['#6e1f3a', '#ff7d66', '#ffe0b8'],
  Gold: ['#5a3408', '#f2ab27', '#fff2b8'],
  Sky: ['#0b3a66', '#3fb2f5', '#dff7ff'],
  Forest: ['#06261a', '#1f8a55', '#b9f2c0'],
  Rose: ['#5b0f3d', '#f0559c', '#ffd3e4'],
  Graphite: ['#0c0f12', '#4d5860', '#cfd8dc'],
  Cream: ['#a58a5b', '#efe0bd', '#fffaf0'],
};
export const INK_NAMES = Object.keys(INKS);
export const HEX = /^#[0-9a-f]{6}$/i;
/** Part of the way from one hex colour towards black or white. */
const blend = (hex: string, to: number, part: number) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - part) + to * part).toString(16).padStart(2, '0')).join('')}`;
/** Whether a batch is named by its ink alone, rather than by what else changed about it. */
export const isInk = (name: string): boolean => HEX.test(name) || INK_NAMES.some((n) => n.toLowerCase() === name.toLowerCase());
export const inkOf = (name: string): readonly [string, string, string] =>
  HEX.test(name) ? [blend(name, 0, 0.62), name, blend(name, 255, 0.72)] : INKS[INK_NAMES.find((n) => n.toLowerCase() === name.toLowerCase()) ?? ''] ?? INKS.Graphite!;

export const STAGE_NAMES: Readonly<Record<Stage, string>> = {
  live: 'Klərvoians is watching', queued: 'In the queue', printing: 'On the press', ready: 'Ready to collect',
  collected: 'Collected', cancelled: 'Cancelled',
};

/** Bigger runs cost less per piece; the press setup is charged once. */
export function quote(product: Product, quantity: number) {
  const off = quantity >= 500 ? 0.22 : quantity >= 250 ? 0.16 : quantity >= 100 ? 0.1 : quantity >= 50 ? 0.05 : 0;
  const { setup } = product;
  const unit = Math.round(product.price * (1 - off) * 100) / 100;
  const minutes = Math.ceil(8 + (quantity / 100) * product.pace);
  return { unit, off, setup, minutes, total: Math.round((unit * quantity + setup) * 100) / 100 };
}
export const money = (n: number, cents = true) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
type Batch = Pick<ReturnType<typeof productOf>, 'min' | 'step'>;
/** The nearest quantity the press can run, never fewer than asked for. */
export const fit = (p: Batch, n: number) => Math.min(Math.floor(2000 / p.step) * p.step, Math.max(p.min, Math.ceil(n / p.step) * p.step));
/** An item as a story names it: "Mugs", "Gift boxes". The chat and the replay must read a change against the same words. */
export const many = (name: string): string => (name.endsWith('s') ? name : `${name}${name.endsWith('x') ? 'es' : 's'}`);
export const usual = (p: Batch) => p.min * 5;
/** What the customer agreed to. Orders from before 2.0 were all made at the starting prices. */
export const termsOf = (o: Pick<Order, 'terms' | 'product' | 'quantity'>) => o.terms ?? quote(basicOf(o.product), o.quantity);

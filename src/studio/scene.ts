/** The artwork as data: layers from back to front, in drawing units. Everything here is pure. */
export interface Point { readonly x: number; readonly y: number }
interface Base {
  readonly id: string; readonly name: string;
  /** Centre, size before turning, and turn in degrees. */
  readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly turn: number;
  readonly opacity: number; readonly flipX: boolean; readonly flipY: boolean; readonly hidden: boolean; readonly locked: boolean;
  /** How far each corner is pulled, as a share of the size: top left, top right, bottom right, bottom left. */
  readonly warp: readonly Point[];
  /** Arches the layer up or down, from -1 to 1. */
  readonly bend: number;
}
export interface Crop { readonly l: number; readonly t: number; readonly r: number; readonly b: number }
export interface ImageLayer extends Base { readonly kind: 'image'; readonly src: string; readonly pixels: number; readonly crop: Crop; readonly light: number; readonly contrast: number; readonly colour: number }
export interface TextLayer extends Base { readonly kind: 'text'; readonly text: string; readonly font: string; readonly weight: number; readonly fill: string; readonly align: 'left' | 'center' | 'right' }
export interface ShapeLayer extends Base { readonly kind: 'shape'; readonly shape: 'rect' | 'circle' | 'triangle' | 'star'; readonly fill: string; readonly round: number; readonly line: string; readonly lineWidth: number }
export interface DrawLayer extends Base { readonly kind: 'draw'; readonly points: readonly Point[]; readonly fill: string; readonly size: number }
export type Layer = ImageLayer | TextLayer | ShapeLayer | DrawLayer;
export interface Scene { readonly w: number; readonly h: number; readonly bg: string; readonly layers: readonly Layer[] }

const FLAT: readonly Point[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
export const MIN = 8;
export const base = (name: string, x: number, y: number, w: number, h: number): Base => ({
  id: crypto.randomUUID(), name, x, y, w: Math.max(MIN, w), h: Math.max(MIN, h), turn: 0, opacity: 1, flipX: false, flipY: false, hidden: false, locked: false, warp: FLAT, bend: 0,
});
export const warped = (l: Layer) => l.bend !== 0 || l.warp.some((p) => p.x !== 0 || p.y !== 0);

const rotate = (p: Point, degrees: number): Point => { const a = (degrees * Math.PI) / 180; return { x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) }; };
/** From the page to the layer's own axes, and back. */
export const toLocal = (l: Base, p: Point) => rotate({ x: p.x - l.x, y: p.y - l.y }, -l.turn);
export const toPage = (l: Base, p: Point) => { const r = rotate(p, l.turn); return { x: r.x + l.x, y: r.y + l.y }; };

/** Where a spot of the flat layer lands once it is pulled and bent. `u` and `v` run from 0 to 1. */
export function place(l: Base, u: number, v: number): Point {
  const corner = (i: number, cx: number, cy: number) => ({ x: (cx - 0.5 + l.warp[i]!.x) * l.w, y: (cy - 0.5 + l.warp[i]!.y) * l.h });
  const [a, b, c, d] = [corner(0, 0, 0), corner(1, 1, 0), corner(2, 1, 1), corner(3, 0, 1)];
  const mix = (k: 'x' | 'y') => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v;
  return { x: mix('x'), y: mix('y') - l.bend * l.h * 0.6 * (1 - (2 * u - 1) ** 2) };
}
/** The outline on the page, used to draw the selection and to find what was clicked. */
export const outline = (l: Base): readonly Point[] => {
  const n = l.bend ? 8 : 1;
  const top = Array.from({ length: n + 1 }, (_, i) => place(l, i / n, 0));
  const low = Array.from({ length: n + 1 }, (_, i) => place(l, 1 - i / n, 1));
  return [...top, ...low].map((p) => toPage(l, p));
};
export function inside(shape: readonly Point[], p: Point): boolean {
  let hit = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [a, b] = [shape[i]!, shape[j]!];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}
export const hit = (s: Scene, p: Point) => s.layers.findLast((l) => !l.hidden && !l.locked && inside(outline(l), p));
export function bounds(layers: readonly Layer[]) {
  const all = layers.flatMap(outline);
  const [xs, ys] = [all.map((p) => p.x), all.map((p) => p.y)];
  return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
}

/** Pulls one handle. The opposite side stays where it is, whatever the turn. */
export function resize(l: Layer, hx: number, hy: number, to: Point, keep: boolean): Layer {
  const p = toLocal(l, to);
  let w = hx ? Math.max(MIN, hx * p.x + l.w / 2) : l.w;
  let h = hy ? Math.max(MIN, hy * p.y + l.h / 2) : l.h;
  if (keep && hx && hy) { const k = Math.max(w / l.w, h / l.h); w = l.w * k; h = l.h * k; }
  const centre = toPage(l, { x: (hx * (w - l.w)) / 2, y: (hy * (h - l.h)) / 2 });
  return { ...l, w, h, ...centre };
}
/** Trims an image from one side. The picture itself does not move or stretch. */
export function trim(l: ImageLayer, hx: number, hy: number, to: Point): ImageLayer {
  const full = { w: l.w / (1 - l.crop.l - l.crop.r), h: l.h / (1 - l.crop.t - l.crop.b) };
  const p = toLocal(l, to);
  const side = (size: number, all: number, far: number, at: number) => { const next = Math.min(all * (1 - far), Math.max(MIN, at + size / 2)); return { next, cut: Math.max(0, 1 - far - next / all) }; };
  // On a mirrored picture the right handle trims what was the left side.
  const [right, low] = [hx > 0 !== l.flipX, hy > 0 !== l.flipY];
  const x = hx ? side(l.w, full.w, right ? l.crop.l : l.crop.r, hx * p.x) : undefined;
  const y = hy ? side(l.h, full.h, low ? l.crop.t : l.crop.b, hy * p.y) : undefined;
  const crop = { ...l.crop, ...(x ? { [right ? 'r' : 'l']: x.cut } : {}), ...(y ? { [low ? 'b' : 't']: y.cut } : {}) };
  const [w, h] = [x?.next ?? l.w, y?.next ?? l.h];
  return { ...l, crop, w, h, ...toPage(l, { x: (hx * (w - l.w)) / 2, y: (hy * (h - l.h)) / 2 }) };
}
/** Pulls one corner on its own. */
export function pull(l: Layer, corner: number, to: Point): Layer {
  const p = toLocal(l, to);
  const [cx, cy] = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]][corner]!;
  const keep = (n: number) => Math.max(-1.5, Math.min(1.5, n));
  return { ...l, warp: l.warp.map((w, i) => (i === corner ? { x: keep(p.x / l.w - cx!), y: keep(p.y / l.h - cy!) } : w)) };
}
/** Sizes a layer to the page: all of it visible, the page covered, or stretched to both edges. */
export function fitTo(s: Scene, l: Layer, how: 'fit' | 'fill' | 'stretch'): Layer {
  const size = how === 'stretch' ? { w: s.w, h: s.h } : (() => { const k = (how === 'fit' ? Math.min : Math.max)(s.w / l.w, s.h / l.h); return { w: l.w * k, h: l.h * k }; })();
  return { ...l, ...size, x: s.w / 2, y: s.h / 2, turn: 0, warp: FLAT, bend: 0 };
}
export type Edge = 'left' | 'right' | 'top' | 'bottom' | 'centreX' | 'centreY';
export function align(s: Scene, l: Layer, edge: Edge): Layer {
  const b = bounds([l]);
  const by = { left: -b.l, right: s.w - b.r, top: -b.t, bottom: s.h - b.b, centreX: s.w / 2 - (b.l + b.r) / 2, centreY: s.h / 2 - (b.t + b.b) / 2 }[edge];
  return edge === 'top' || edge === 'bottom' || edge === 'centreY' ? { ...l, y: l.y + by } : { ...l, x: l.x + by };
}
/** Moves layers, and lets their edges and centre catch the page's edges and centre. */
export function drag(s: Scene, layers: readonly Layer[], dx: number, dy: number, near: number) {
  const b = bounds(layers);
  const snap = (from: readonly number[], to: readonly number[], d: number) => {
    let best: { by: number; at: number } | undefined;
    for (const f of from) for (const t of to) { const by = t - f - d; if (Math.abs(by) < near && (!best || Math.abs(by) < Math.abs(best.by))) best = { by, at: t }; }
    return best;
  };
  const sx = snap([b.l, (b.l + b.r) / 2, b.r], [0, s.w / 2, s.w], dx);
  const sy = snap([b.t, (b.t + b.b) / 2, b.b], [0, s.h / 2, s.h], dy);
  return { layers: layers.map((l) => ({ ...l, x: l.x + dx + (sx?.by ?? 0), y: l.y + dy + (sy?.by ?? 0) })), guideX: sx?.at, guideY: sy?.at };
}
/** Moves the design to another product's print area. Everything keeps its proportions. */
export function repage(s: Scene, w: number, h: number): Scene {
  const k = Math.min(w / s.w, h / s.h);
  return { ...s, w, h, layers: s.layers.map((l) => ({ ...l, x: w / 2 + (l.x - s.w / 2) * k, y: h / 2 + (l.y - s.h / 2) * k, w: l.w * k, h: l.h * k, ...(l.kind === 'draw' ? { size: l.size * k } : l.kind === 'shape' ? { lineWidth: l.lineWidth * k } : {}) })) };
}
export const change = (s: Scene, ids: readonly string[], f: (l: Layer) => Layer): Scene => ({ ...s, layers: s.layers.map((l) => (ids.includes(l.id) ? f(l) : l)) });
export const without = (s: Scene, ids: readonly string[]): Scene => ({ ...s, layers: s.layers.filter((l) => !ids.includes(l.id)) });
export function reorder(s: Scene, id: string, to: 'front' | 'back' | 'up' | 'down'): Scene {
  const i = s.layers.findIndex((l) => l.id === id);
  if (i < 0) return s;
  const rest = s.layers.filter((l) => l.id !== id);
  const at = { front: rest.length, back: 0, up: Math.min(rest.length, i + 1), down: Math.max(0, i - 1) }[to];
  return { ...s, layers: [...rest.slice(0, at), s.layers[i]!, ...rest.slice(at)] };
}
export const copyOf = (l: Layer, by: number): Layer => ({ ...l, id: crypto.randomUUID(), x: l.x + by, y: l.y + by, locked: false });

/** Turns a stroke into a layer whose points are shares of its own box, so it can be stretched like the rest. */
export function stroke(points: readonly Point[], fill: string, size: number): DrawLayer {
  const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
  const [l, t] = [Math.min(...xs) - size / 2, Math.min(...ys) - size / 2];
  const [w, h] = [Math.max(...xs) + size / 2 - l, Math.max(...ys) + size / 2 - t];
  return { ...base('Drawing', l + w / 2, t + h / 2, w, h), kind: 'draw', fill, size, points: points.map((p) => ({ x: (p.x - l) / w, y: (p.y - t) / h })) };
}
/** The width in pixels the artwork can honestly claim: the weakest photo sets it. Text and shapes stay sharp at any size. */
export function sharpness(s: Scene): number {
  const photos = s.layers.filter((l): l is ImageLayer => l.kind === 'image' && !l.hidden);
  return Math.round(Math.min(12_000, ...photos.map((l) => (l.pixels * (1 - l.crop.l - l.crop.r) * s.w) / l.w)));
}
/** Opens a saved scene. Anything that does not look like one gives undefined. */
export function readScene(text: string | undefined): Scene | undefined {
  try {
    const s = JSON.parse(text ?? 'null') as Scene | null;
    const ok = s && s.w > 0 && s.h > 0 && typeof s.bg === 'string' && Array.isArray(s.layers)
      && s.layers.every((l: Layer) => ['image', 'text', 'shape', 'draw'].includes(l.kind) && [l.x, l.y, l.w, l.h, l.turn].every(Number.isFinite) && l.warp?.length === 4 && (l.kind === 'image' ? typeof l.src === 'string' && l.src.startsWith('data:image/') && !!l.crop : l.kind === 'text' ? typeof l.text === 'string' && typeof l.fill === 'string' : l.kind === 'draw' ? Array.isArray(l.points) : typeof l.fill === 'string'));
    return ok ? s : undefined;
  } catch { return undefined; }
}

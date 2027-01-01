import { loadImage } from '../ui/art.ts';
import { place, warped, type ImageLayer, type Layer, type Scene, type TextLayer } from './scene.ts';

const LINE = 1.18;
const fontOf = (l: Pick<TextLayer, 'font' | 'weight'>, px: number) => `${l.weight} ${px}px ${l.font}`;
let ruler: CanvasRenderingContext2D | null = null;
/** The natural size of a piece of text at 100 units per line. Its box is stretched from there. */
export function measure(l: Pick<TextLayer, 'font' | 'weight' | 'text'>) {
  ruler ??= document.createElement('canvas').getContext('2d')!;
  ruler.font = fontOf(l, 100);
  const lines = l.text.split('\n');
  return { lines, w: Math.max(20, ...lines.map((t) => ruler!.measureText(t).width)), h: lines.length * 100 * LINE };
}
/** Changes the words or the face and keeps the same letter size. */
export function retext(l: TextLayer, next: Partial<Pick<TextLayer, 'text' | 'font' | 'weight'>>): TextLayer {
  const [was, now] = [measure(l), measure({ ...l, ...next })];
  return { ...l, ...next, w: (l.w / was.w) * now.w, h: (l.h / was.h) * now.h };
}
const clamp = (n: number) => (n < 0 ? 0 : n > 255 ? 255 : n);
function tone(c: CanvasRenderingContext2D, w: number, h: number, l: ImageLayer) {
  if (l.light === 1 && l.contrast === 1 && l.colour === 1) return;
  const data = c.getImageData(0, 0, w, h);
  const d = data.data;
  for (let i = 0; i < d.length; i += 4) {
    const grey = 0.3 * d[i]! + 0.59 * d[i + 1]! + 0.11 * d[i + 2]!;
    for (let k = 0; k < 3; k++) d[i + k] = clamp(((grey + (d[i + k]! - grey) * l.colour) * l.light - 128) * l.contrast + 128);
  }
  c.putImageData(data, 0, 0);
}
/** Draws one layer flat, into its own box. */
function flat(c: CanvasRenderingContext2D, l: Layer, w: number, h: number, image: HTMLImageElement | undefined) {
  if (l.kind === 'image') {
    if (!image) return;
    const { l: x, t: y, r, b } = l.crop;
    c.drawImage(image, x * image.width, y * image.height, (1 - x - r) * image.width, (1 - y - b) * image.height, 0, 0, w, h);
    tone(c, w, h, l);
  } else if (l.kind === 'text') {
    const m = measure(l);
    c.scale(w / m.w, h / m.h);
    c.font = fontOf(l, 100); c.fillStyle = l.fill; c.textAlign = l.align; c.textBaseline = 'alphabetic';
    const x = l.align === 'left' ? 0 : l.align === 'right' ? m.w : m.w / 2;
    m.lines.forEach((t, i) => c.fillText(t, x, (i + 0.82) * 100 * LINE));
  } else if (l.kind === 'draw') {
    c.strokeStyle = l.fill; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = l.size * (w / l.w);
    c.beginPath();
    l.points.forEach((p, i) => (i ? c.lineTo(p.x * w, p.y * h) : c.moveTo(p.x * w, p.y * h)));
    if (l.points.length === 1) c.lineTo(l.points[0]!.x * w + 0.1, l.points[0]!.y * h);
    c.stroke();
  } else {
    const k = w / l.w;
    const e = (l.lineWidth * k) / 2;
    const [iw, ih] = [w - 2 * e, h - 2 * e];
    c.beginPath();
    if (l.shape === 'rect') c.roundRect(e, e, iw, ih, (Math.min(iw, ih) / 2) * l.round);
    else if (l.shape === 'circle') c.ellipse(w / 2, h / 2, iw / 2, ih / 2, 0, 0, 7);
    else if (l.shape === 'triangle') { c.moveTo(w / 2, e); c.lineTo(w - e, h - e); c.lineTo(e, h - e); c.closePath(); }
    else { for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2; const r = i % 2 ? 0.42 : 1; c.lineTo(w / 2 + (Math.cos(a) * r * iw) / 2, h / 2 + (Math.sin(a) * r * ih) / 2); } c.closePath(); }
    c.fillStyle = l.fill; c.fill();
    if (e) { c.lineWidth = 2 * e; c.strokeStyle = l.line; c.lineJoin = 'round'; c.stroke(); }
  }
}
const sources = new WeakMap<Layer, { readonly scale: number; readonly image: HTMLImageElement | undefined; readonly canvas: HTMLCanvasElement }>();
/** The flat picture of a layer. Moving a layer makes a new object, so the last few are also kept by what they show. */
const recent = new Map<string, { readonly scale: number; readonly image: HTMLImageElement | undefined; readonly canvas: HTMLCanvasElement }>();
function sourceOf(l: Layer, scale: number, image: HTMLImageElement | undefined) {
  const held = sources.get(l);
  if (held && held.scale === scale && held.image === image) return held.canvas;
  const { x: _x, y: _y, turn: _t, opacity: _o, flipX: _fx, flipY: _fy, warp: _w, bend: _b, hidden: _h, locked: _l, name: _n, ...shown } = l;
  const key = JSON.stringify(l.kind === 'image' ? { ...shown, src: l.src.length } : shown);
  const known = recent.get(key);
  if (known && known.scale === scale && known.image === image) { sources.set(l, known); return known.canvas; }
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.min(2400, Math.round(l.w * scale)));
  canvas.height = Math.max(1, Math.min(2400, Math.round(l.h * scale)));
  flat(canvas.getContext('2d', { willReadFrequently: l.kind === 'image' })!, l, canvas.width, canvas.height, image);
  const made = { scale, image, canvas };
  if (recent.size > 40) recent.clear();
  // Text drawn before its font arrives is only a stand-in, so it is not kept.
  if (l.kind === 'text' && !document.fonts.check(fontOf(l, 100))) return canvas;
  recent.set(key, made);
  sources.set(l, made);
  return canvas;
}
/** Draws a picture through a bent grid, as pairs of triangles. */
function mesh(c: CanvasRenderingContext2D, l: Layer, src: HTMLCanvasElement) {
  const n = 14;
  const [w, h] = [src.width, src.height];
  const grid = Array.from({ length: n + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => place(l, i / n, j / n)));
  // A mirrored layer keeps its corners where they are and turns the picture inside them.
  const [u, v] = [(s: number) => (l.flipX ? w - s : s), (s: number) => (l.flipY ? h - s : s)];
  const part = (i: number, j: number, ends: readonly (readonly [number, number])[]) => {
    const [p0, p1, p2] = ends.map(([a, b]) => ({ ...grid[j + b]![i + a]!, u: u(((i + a) / n) * w), v: v(((j + b) / n) * h) })) as [P, P, P];
    const det = (p1.u - p0.u) * (p2.v - p0.v) - (p2.u - p0.u) * (p1.v - p0.v);
    if (!det) return;
    const solve = (k: 'x' | 'y') => { const a = ((p1[k] - p0[k]) * (p2.v - p0.v) - (p2[k] - p0[k]) * (p1.v - p0.v)) / det; const b = ((p2[k] - p0[k]) * (p1.u - p0.u) - (p1[k] - p0[k]) * (p2.u - p0.u)) / det; return [a, b, p0[k] - a * p0.u - b * p0.v] as const; };
    const [ax, bx, cx] = solve('x');
    const [ay, by, cy] = solve('y');
    c.save();
    // Each piece reaches a little past its edges, so no seam shows between them.
    const mid = { x: (p0.x + p1.x + p2.x) / 3, y: (p0.y + p1.y + p2.y) / 3 };
    c.beginPath();
    for (const p of [p0, p1, p2]) { const d = Math.hypot(p.x - mid.x, p.y - mid.y) || 1; c.lineTo(p.x + ((p.x - mid.x) / d) * 0.8, p.y + ((p.y - mid.y) / d) * 0.8); }
    c.clip();
    c.transform(ax, ay, bx, by, cx, cy);
    c.drawImage(src, 0, 0);
    c.restore();
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { part(i, j, [[0, 0], [1, 0], [0, 1]]); part(i, j, [[1, 0], [1, 1], [0, 1]]); }
}
interface P { readonly x: number; readonly y: number; readonly u: number; readonly v: number }

export type Images = ReadonlyMap<string, HTMLImageElement>;
export async function imagesOf(s: Scene): Promise<Images> {
  const all = [...new Set(s.layers.flatMap((l) => (l.kind === 'image' ? [l.src] : [])))];
  const ready = await Promise.all(all.map(async (src) => [src, await loadImage(src)] as const));
  return new Map(ready.filter((x): x is readonly [string, HTMLImageElement] => !!x[1]));
}
export function paint(canvas: HTMLCanvasElement, s: Scene, images: Images, scale: number, clear = true) {
  const c = canvas.getContext('2d')!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (clear) c.clearRect(0, 0, canvas.width, canvas.height);
  if (s.bg) { c.fillStyle = s.bg; c.fillRect(0, 0, canvas.width, canvas.height); }
  for (const l of s.layers) {
    if (l.hidden) continue;
    const src = sourceOf(l, warped(l) ? scale * 1.6 : scale, l.kind === 'image' ? images.get(l.src) : undefined);
    c.save();
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.globalAlpha = l.opacity;
    c.translate(l.x, l.y);
    c.rotate((l.turn * Math.PI) / 180);
    if (!warped(l)) { c.scale(l.flipX ? -1 : 1, l.flipY ? -1 : 1); c.drawImage(src, -l.w / 2, -l.h / 2, l.w, l.h); }
    else if (l.opacity === 1) mesh(c, l, src);
    else {
      // The pieces overlap slightly, so a see-through layer is joined first and faded after.
      const whole = document.createElement('canvas');
      whole.width = canvas.width; whole.height = canvas.height;
      const w = whole.getContext('2d')!;
      w.setTransform(c.getTransform());
      mesh(w, l, src);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(whole, 0, 0);
    }
    c.restore();
  }
}
/** The finished artwork, `long` pixels on its longer side. */
export async function flatten(s: Scene, long: number): Promise<HTMLCanvasElement> {
  const images = await imagesOf(s);
  await Promise.all(s.layers.map((l) => (l.kind === 'text' ? document.fonts.load(fontOf(l, 100)) : undefined)));
  const scale = long / Math.max(s.w, s.h);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(s.w * scale);
  canvas.height = Math.round(s.h * scale);
  paint(canvas, s, images, scale);
  return canvas;
}
/** Clears the plain colour around a picture, working in from its edges. Returns undefined when the edges are not plain. */
export async function cutOut(src: string): Promise<string | undefined> {
  const image = await loadImage(src);
  if (!image) return undefined;
  const [w, h] = [image.width, image.height];
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(image, 0, 0);
  const data = c.getImageData(0, 0, w, h);
  const d = data.data;
  const corners = [0, w - 1, (h - 1) * w, h * w - 1].map((i) => [d[i * 4]!, d[i * 4 + 1]!, d[i * 4 + 2]!] as const);
  const far = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
  const back = corners.find((x) => corners.filter((y) => far(x, y) < 40).length >= 3);
  if (!back) return undefined;
  const seen = new Uint8Array(w * h);
  const queue: number[] = [];
  const look = (i: number) => { if (seen[i]) return; seen[i] = 1; if (far([d[i * 4]!, d[i * 4 + 1]!, d[i * 4 + 2]!], back) < 52) queue.push(i); };
  for (let x = 0; x < w; x++) { look(x); look((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { look(y * w); look(y * w + w - 1); }
  while (queue.length) {
    const i = queue.pop()!;
    d[i * 4 + 3] = 0;
    const x = i % w;
    if (x) look(i - 1);
    if (x < w - 1) look(i + 1);
    if (i >= w) look(i - w);
    if (i < w * (h - 1)) look(i + w);
  }
  c.putImageData(data, 0, 0);
  return canvas.toDataURL('image/webp', 0.88);
}

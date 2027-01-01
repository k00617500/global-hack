import { measure } from './render.ts';
import { base, type Layer, type Scene, type ShapeLayer, type TextLayer } from './scene.ts';

export const FONTS = [
  { value: '"Manrope Variable", sans-serif', label: 'Manrope' }, { value: '"Geist Variable", sans-serif', label: 'Geist' }, { value: 'Georgia, serif', label: 'Georgia' },
  { value: 'Impact, Haettenschweiler, sans-serif', label: 'Impact' }, { value: '"Courier New", monospace', label: 'Courier' }, { value: '"Segoe Script", "Brush Script MT", cursive', label: 'Script' },
] as const;
export const COLOURS = ['#17211c', '#ffffff', '#1f8a55', '#a6e22b', '#3fb2f5', '#2a49d8', '#8b5cf6', '#f0559c', '#ff4a3d', '#ff8a3d', '#f2ab27', '#efe0bd', '#9c1562', '#e0124c', '#ff97bf', '#080047', '#b80404', '#ffe56b'] as const;

export function textLayer(s: Pick<Scene, 'w' | 'h'>, text: string, o: { width?: number; y?: number; fill?: string; font?: string; weight?: number } = {}): TextLayer {
  const look = { text, font: o.font ?? FONTS[0].value, weight: o.weight ?? 800 };
  const m = measure(look);
  const k = Math.min((s.w * (o.width ?? 0.6)) / m.w, (s.h * 0.8) / m.h);
  return { ...base(text.split('\n')[0]!.slice(0, 24) || 'Text', s.w / 2, s.h * (o.y ?? 0.5), m.w * k, m.h * k), kind: 'text', ...look, fill: o.fill ?? COLOURS[0], align: 'center' };
}
export function shapeLayer(s: Pick<Scene, 'w' | 'h'>, shape: ShapeLayer['shape'], o: { size?: number; w?: number; h?: number; x?: number; y?: number; fill?: string; round?: number } = {}): ShapeLayer {
  const side = Math.min(s.w, s.h) * (o.size ?? 0.36);
  const name = { rect: 'Rectangle', circle: 'Circle', triangle: 'Triangle', star: 'Star' }[shape];
  return { ...base(name, s.w * (o.x ?? 0.5), s.h * (o.y ?? 0.5), o.w ? s.w * o.w : side, o.h ? s.h * o.h : side), kind: 'shape', shape, fill: o.fill ?? COLOURS[2], round: o.round ?? 0, line: COLOURS[0], lineWidth: 0 };
}
/** Ready-made pages to start from. Each one fits whatever product is open. */
export const STARTERS: readonly { readonly name: string; readonly bg: string; readonly make: (s: Scene) => readonly Layer[] }[] = [
  { name: 'Sunrise', bg: '#ffe7cf', make: (s) => [
    shapeLayer(s, 'circle', { size: 0.62, y: 0.46, fill: '#ff8a3d' }), shapeLayer(s, 'rect', { w: 1.1, h: 0.4, y: 0.84, fill: '#1f8a55' }), textLayer(s, 'GOOD\nMORNING', { width: 0.62, y: 0.8, fill: '#ffffff' })] },
  { name: 'Badge', bg: '', make: (s) => [
    shapeLayer(s, 'star', { size: 0.9, fill: '#f2ab27' }), shapeLayer(s, 'circle', { size: 0.56, fill: '#17211c' }), textLayer(s, 'BEST\nIN TOWN', { width: Math.min(0.36, (0.36 * s.h) / s.w), fill: '#ffffff' })] },
  { name: 'Arch', bg: '#dff0fb', make: (s) => [
    { ...textLayer(s, 'SUMMER CLUB', { width: 0.78, y: 0.36, fill: '#2a49d8' }), bend: 0.9 }, shapeLayer(s, 'circle', { size: 0.34, y: 0.64, fill: '#f0559c' }), textLayer(s, 'since today', { width: 0.3, y: 0.88, fill: '#2a49d8', font: FONTS[2].value, weight: 400 })] },
  { name: 'Blocks', bg: '#ffffff', make: (s) => Array.from({ length: 12 }, (_, i) => shapeLayer(s, (['rect', 'circle', 'triangle'] as const)[(i * 5) % 3]!, {
    w: 1 / 4, h: 1 / 3, x: ((i % 4) + 0.5) / 4, y: (Math.floor(i / 4) + 0.5) / 3, fill: COLOURS[2 + ((i * 7) % 10)]! })) },
];

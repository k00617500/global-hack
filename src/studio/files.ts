import { separate } from '../analytics/inks.ts';
import type { Design } from '../shop/types.ts';
import { base, sharpness, type ImageLayer, type Scene } from './scene.ts';
import { flatten } from './render.ts';

const LIMIT = 12 * 1024 * 1024;
export const ACCEPT = 'image/png,image/jpeg,image/webp';
export interface Opened { readonly name: string; readonly width: number; readonly height: number; readonly canvas: HTMLCanvasElement }
/** Reads a picture. Redrawing it drops its metadata, including where a photo was taken. */
export async function openImage(file: File): Promise<Opened> {
  if (!ACCEPT.split(',').includes(file.type)) throw new Error('Choose a PNG, JPEG or WebP image.');
  if (file.size > LIMIT) throw new Error('That file is over 12 MB. Export a smaller one.');
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('That image could not be opened.'); });
  const k = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * k));
  canvas.height = Math.max(1, Math.round(bitmap.height * k));
  canvas.getContext('2d', { willReadFrequently: true })!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const made = { name: file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Design', width: bitmap.width, height: bitmap.height, canvas };
  bitmap.close();
  return made;
}
export function inspect(canvas: HTMLCanvasElement): Pick<Design, 'image' | 'inks' | 'coverage'> {
  const { inks, coverage } = separate(canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height).data);
  return { image: canvas.toDataURL('image/webp', 0.84), inks, coverage };
}
/** A picture as a layer, sized to sit inside the page. */
export function imageLayer(s: Pick<Scene, 'w' | 'h'>, name: string, src: string, width: number, height: number, share = 0.8): ImageLayer {
  const k = Math.min((s.w * share) / width, (s.h * share) / height);
  return { ...base(name, s.w / 2, s.h / 2, width * k, height * k), kind: 'image', src, pixels: width, crop: { l: 0, t: 0, r: 0, b: 0 }, light: 1, contrast: 1, colour: 1 };
}
export async function designOf(s: Scene): Promise<Omit<Design, 'id' | 'at' | 'owner' | 'name'>> {
  const width = sharpness(s);
  return { ...inspect(await flatten(s, 900)), width, height: Math.round((width * s.h) / s.w), scene: JSON.stringify(s) };
}
export async function savePng(s: Scene, name: string) {
  const canvas = await flatten(s, 2400);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  if (!blob) throw new Error('This browser could not make the file.');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${name.replace(/[^\w -]/g, '').trim() || 'design'}.png`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

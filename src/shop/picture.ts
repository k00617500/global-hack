import { separate } from '../analytics/inks.ts';
import type { Design } from './types.ts';

const LIMIT = 12 * 1024 * 1024;
export const ACCEPT = 'image/png,image/jpeg,image/webp';
/**
 * Reads a picture someone wants to send or print. Redrawing it at a smaller size drops its metadata,
 * including where a photo was taken, and keeps the browser from filling up.
 */
export async function readPicture(file: File): Promise<Omit<Design, 'id' | 'at' | 'owner'>> {
  if (!ACCEPT.split(',').includes(file.type)) throw new Error('Choose a PNG, JPEG or WebP image.');
  if (file.size > LIMIT) throw new Error('That file is over 12 MB. Export a smaller one.');
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('That image could not be opened.'); });
  const k = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * k));
  canvas.height = Math.max(1, Math.round(bitmap.height * k));
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const { inks, coverage } = separate(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
  // A browser that cannot write WebP answers with a much larger PNG, so JPEG on white is used there.
  let image = canvas.toDataURL('image/webp', 0.84);
  if (!image.startsWith('data:image/webp')) {
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    image = canvas.toDataURL('image/jpeg', 0.84);
  }
  const made = { name: file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Picture', image, width: bitmap.width, height: bitmap.height, inks, coverage };
  bitmap.close();
  return made;
}

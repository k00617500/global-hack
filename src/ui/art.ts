import { inkOf } from '../shop/catalog.ts';

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** House artwork for orders without an upload. The job name picks the composition, the ink the colours. */
export function drawArt(c: CanvasRenderingContext2D, w: number, h: number, ink: string, label: string, image?: HTMLImageElement) {
  const [deep, mid, light] = inkOf(ink);
  if (image) {
    c.fillStyle = '#fff';
    c.fillRect(0, 0, w, h);
    const k = Math.min(w / image.width, h / image.height);
    c.drawImage(image, (w - image.width * k) / 2, (h - image.height * k) / 2, image.width * k, image.height * k);
    return;
  }
  const seed = hash(label);
  const wash = c.createLinearGradient(0, 0, w * 0.3, h);
  wash.addColorStop(0, deep); wash.addColorStop(0.55, mid); wash.addColorStop(1, light);
  c.fillStyle = wash;
  c.fillRect(0, 0, w, h);
  const kind = seed % 4;
  const unit = Math.min(w, h);
  if (kind === 0) {
    // Soft clouds of ink, broken into small squares towards one corner.
    for (let i = 0; i < 7; i++) {
      const [x, y, r] = [w * (((seed >> i) % 10) / 10), h * (((seed >> (i + 4)) % 10) / 10), unit * (0.34 + 0.05 * i)];
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, i % 2 ? light : mid); g.addColorStop(1, `${i % 2 ? light : mid}00`);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    const s = unit / 24;
    for (let y = 0; y * s < h; y++) for (let x = 0; x * s < w; x++) {
      const near = (x * s) / w - (y * s) / h;
      if (hash(`${seed}${x}/${y}`) % 100 < near * 90) { c.fillStyle = hash(`${y}${x}`) % 2 ? light : mid; c.fillRect(x * s, y * s, s + 0.5, s + 0.5); }
    }
  } else if (kind === 1) {
    const step = unit / 15;
    for (let y = step / 2; y < h; y += step) for (let x = step / 2; x < w; x += step) {
      const d = Math.hypot(x - w * 0.66, y - h * 0.36) / unit;
      c.fillStyle = d < 0.42 ? light : deep;
      c.beginPath();
      c.arc(x, y, step * 0.47 * Math.abs(Math.cos(d * 3.4)), 0, 7);
      c.fill();
    }
  } else if (kind === 2) {
    for (let i = 9; i > 0; i--) {
      c.fillStyle = i % 3 === 0 ? light : i % 3 === 1 ? mid : deep;
      c.beginPath();
      c.arc(w * 0.5, h * 0.62, unit * 0.078 * i, Math.PI, 0);
      c.fill();
    }
    c.fillStyle = light;
    c.fillRect(w * 0.5 - unit * 0.7, h * 0.62, unit * 1.4, unit * 0.018);
  } else {
    c.save();
    c.translate(w * 0.5, h * 0.46);
    for (let i = 0; i < 16; i++) {
      c.rotate(Math.PI / 8);
      const g = c.createLinearGradient(0, 0, 0, -unit * 0.46);
      g.addColorStop(0, deep); g.addColorStop(0.5, mid); g.addColorStop(1, light);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(unit * 0.15, -unit * 0.28, 0, -unit * 0.46);
      c.quadraticCurveTo(-unit * 0.05, -unit * 0.2, 0, 0);
      c.fill();
    }
    c.restore();
  }
  const words = label.split(' ').slice(0, 2);
  const size = Math.min(unit * 0.15, (w * 1.5) / Math.max(...words.map((x) => x.length), 4));
  c.font = `800 ${size}px "Manrope Variable", sans-serif`;
  c.textBaseline = 'alphabetic';
  c.fillStyle = ['Cream', 'Lime', 'Gold', 'Sky'].includes(ink) && kind !== 1 ? deep : '#fff';
  words.forEach((word, i) => c.fillText(word, unit * 0.07, h - unit * 0.08 - (words.length - 1 - i) * size * 0.95, w * 0.88));
}
const images = new Map<string, Promise<HTMLImageElement | undefined>>();
export function loadImage(src: string | undefined): Promise<HTMLImageElement | undefined> {
  if (!src) return Promise.resolve(undefined);
  const known = images.get(src);
  if (known) return known;
  const job = new Promise<HTMLImageElement | undefined>((done) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => done(undefined);
    img.src = src;
  });
  if (images.size > 40) images.clear();
  images.set(src, job);
  return job;
}

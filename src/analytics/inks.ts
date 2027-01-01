/** Splits artwork into the few inks a press would need, by k-means on its pixels. */
export interface Separation { readonly inks: readonly { readonly hex: string; readonly share: number }[]; readonly coverage: number }
type Rgb = readonly [number, number, number];
const gap = (a: Rgb, b: Rgb) => 2 * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + 3 * (a[2] - b[2]) ** 2;
const hex = (c: Rgb) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

export function separate(data: ArrayLike<number>, k = 5): Separation {
  const all = Math.floor(data.length / 4);
  const skip = Math.max(1, Math.floor(all / 6000));
  const pixels: Rgb[] = [];
  let seen = 0;
  for (let i = 0; i < all; i += skip) {
    seen++;
    const [r, g, b, a] = [data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!, data[i * 4 + 3]!];
    // Clear or white pixels are bare stock. No ink goes there.
    if (a > 40 && Math.min(r, g, b) < 244) pixels.push([r, g, b]);
  }
  if (!pixels.length) return { inks: [], coverage: 0 };
  const centres: Rgb[] = [pixels[0]!];
  while (centres.length < k) {
    // Next start: the pixel furthest from every ink chosen so far. No randomness, so results repeat.
    let far = pixels[0]!;
    let most = 0;
    for (const p of pixels) {
      const d = Math.min(...centres.map((c) => gap(p, c)));
      if (d > most) { most = d; far = p; }
    }
    if (most < 1800) break;
    centres.push(far);
  }
  let counts: number[] = [];
  for (let round = 0; round < 12; round++) {
    const sums = centres.map(() => [0, 0, 0, 0] as [number, number, number, number]);
    for (const p of pixels) {
      let near = 0;
      for (let c = 1; c < centres.length; c++) if (gap(p, centres[c]!) < gap(p, centres[near]!)) near = c;
      const s = sums[near]!;
      s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
    }
    sums.forEach((s, i) => { if (s[3]) centres[i] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
    counts = sums.map((s) => s[3]);
  }
  return {
    coverage: pixels.length / seen,
    inks: centres.map((c, i) => ({ hex: hex(c), share: counts[i]! / pixels.length })).filter((i) => i.share > 0.01).sort((a, b) => b.share - a.share),
  };
}
export function resolution(pixels: number, inches: number) {
  const dpi = Math.round(pixels / inches);
  return { dpi, verdict: dpi >= 200 ? 'sharp' : dpi >= 110 ? 'soft' : 'blurry' } as const;
}

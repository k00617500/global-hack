import { describe, expect, it } from 'vitest';
import { align, base, bounds, copyOf, drag, fitTo, hit, pull, readScene, reorder, repage, resize, sharpness, stroke, toPage, trim, warped, type ImageLayer, type Scene, type ShapeLayer } from '../src/studio/scene.ts';

const box = (over: Partial<ShapeLayer> = {}): ShapeLayer => ({ ...base('Box', 100, 100, 80, 40), kind: 'shape', shape: 'rect', fill: '#000000', round: 0, line: '#000000', lineWidth: 0, ...over });
const photo = (over: Partial<ImageLayer> = {}): ImageLayer => ({ ...base('Photo', 100, 100, 200, 100), kind: 'image', src: 'data:image/png;base64,AA', pixels: 1000, crop: { l: 0, t: 0, r: 0, b: 0 }, light: 1, contrast: 1, colour: 1, ...over });
const scene = (...layers: Scene['layers']): Scene => ({ w: 400, h: 200, bg: '#ffffff', layers });
const near = (a: { x: number; y: number }, b: { x: number; y: number }) => { expect(a.x).toBeCloseTo(b.x); expect(a.y).toBeCloseTo(b.y); };

describe('shaping a layer', () => {
  it('keeps the opposite corner in place, turned or not', () => {
    for (const turn of [0, 30, 90, -145]) {
      const l = box({ turn });
      const far = toPage(l, { x: -l.w / 2, y: -l.h / 2 });
      const next = resize(l, 1, 1, toPage(l, { x: 90, y: 70 }), false);
      expect([next.w, next.h].map(Math.round)).toEqual([130, 90]);
      near(toPage(next, { x: -next.w / 2, y: -next.h / 2 }), far);
    }
  });
  it('scales in proportion from a corner, stretches from a side, and never vanishes', () => {
    const kept = resize(box(), 1, 1, { x: 220, y: 120 }, true);
    expect(kept.w / kept.h).toBeCloseTo(2);
    expect(resize(box(), 1, 0, { x: 200, y: 0 }, true)).toMatchObject({ w: 140, h: 40 });
    expect(resize(box(), 1, 1, { x: -900, y: -900 }, false)).toMatchObject({ w: 8, h: 8 });
  });
  it('pulls one corner and leaves the rest, then flattens when fitted', () => {
    const l = pull(box(), 0, { x: 50, y: 70 });
    expect(l.warp.slice(1)).toEqual(box().warp.slice(1));
    near(l.warp[0]!, { x: -10 / 80, y: -10 / 40 });
    expect(warped(l)).toBe(true);
    expect(warped(fitTo(scene(), l, 'fit'))).toBe(false);
  });
  it('fits inside, fills over, or stretches to the page', () => {
    const size = (how: 'fit' | 'fill' | 'stretch') => { const { w, h } = fitTo(scene(), photo({ w: 100, h: 100 }), how); return [w, h]; };
    expect([size('fit'), size('fill'), size('stretch')]).toEqual([[200, 200], [400, 400], [400, 200]]);
  });
  it('trims without moving the picture, and trims the other side when mirrored', () => {
    const cut = trim(photo(), 1, 0, { x: 150, y: 100 });
    expect(cut).toMatchObject({ w: 150, x: 75, crop: { l: 0, r: 0.25 } });
    expect(trim(photo({ flipX: true }), 1, 0, { x: 150, y: 100 }).crop).toMatchObject({ l: 0.25, r: 0 });
    expect(trim(cut, 1, 0, { x: 900, y: 100 })).toMatchObject({ w: 200, crop: { r: 0 } });
  });
});

describe('arranging layers', () => {
  it('finds the top layer under the pointer, skipping hidden and locked ones', () => {
    const [low, top] = [box(), box()];
    expect(hit(scene(low, top), { x: 100, y: 100 })).toBe(top);
    expect(hit(scene(low, { ...top, locked: true }), { x: 100, y: 100 })).toBe(low);
    expect(hit(scene({ ...low, hidden: true }), { x: 100, y: 100 })).toBeUndefined();
    expect(hit(scene(low), { x: 10, y: 10 })).toBeUndefined();
  });
  it('catches the middle of the page while dragging, and aligns to the edges', () => {
    const moved = drag(scene(), [box()], 97, 0, 6);
    expect(moved).toMatchObject({ guideX: 200, guideY: 100 });
    expect(moved.layers[0]!.x).toBe(200);
    expect(drag(scene(), [box()], 50, 30, 6)).toMatchObject({ guideX: undefined, guideY: undefined });
    expect(bounds([align(scene(), box({ turn: 90 }), 'left')]).l).toBeCloseTo(0);
  });
  it('changes the order, copies with a new id, and keeps proportions on another product', () => {
    const [a, b, c] = [box(), box(), box()];
    const order = (to: 'front' | 'back' | 'up' | 'down', id: string) => reorder(scene(a, b, c), id, to).layers.map((l) => l.id);
    expect(order('front', a.id)).toEqual([b.id, c.id, a.id]);
    expect(order('back', c.id)).toEqual([c.id, a.id, b.id]);
    expect(order('up', c.id)).toEqual([a.id, b.id, c.id]);
    expect(copyOf({ ...a, locked: true }, 10)).toMatchObject({ x: 110, locked: false });
    expect(copyOf(a, 10).id).not.toBe(a.id);
    const small = repage(scene(box({ x: 200, y: 100 })), 200, 200);
    expect(small.layers[0]).toMatchObject({ x: 100, y: 100, w: 40, h: 20 });
  });
  it('boxes a stroke, and counts only the sharpness photos really have', () => {
    const s = stroke([{ x: 10, y: 10 }, { x: 110, y: 60 }], '#000000', 10);
    expect(s).toMatchObject({ w: 110, h: 60, x: 60, y: 35 });
    expect(sharpness(scene(photo({ w: 400 })))).toBe(1000);
    expect(sharpness(scene(photo({ w: 400, crop: { l: 0.5, r: 0, t: 0, b: 0 } })))).toBe(500);
    expect(sharpness(scene(box()))).toBe(12_000);
  });
});

describe('opening a saved design', () => {
  it('opens its own files and nothing that points elsewhere or is broken', () => {
    const good = scene(photo(), box());
    expect(readScene(JSON.stringify(good))).toEqual(good);
    for (const bad of [undefined, '', '{', '[]', '{"w":1}', JSON.stringify({ ...good, w: 0 }), JSON.stringify(scene(photo({ src: 'https://example.com/a.png' }))), JSON.stringify(scene({ ...box(), kind: 'script' } as never)), JSON.stringify(scene({ ...box(), warp: [] }))]) expect(readScene(bad), bad).toBeUndefined();
  });
});

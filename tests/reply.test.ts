import { describe, expect, it } from 'vitest';
import { productOf, quote } from '../src/shop/catalog.ts';
import { finishingOnly, readRevision } from '../src/shop/scenario.ts';
import { inkSaid, pressSaid, productSaid, secondsSaid } from '../src/shop/reply.ts';

describe('typed answers in the scenario chat', () => {
  it('lets the printing carry on for finishing work', () => {
    expect(readRevision('Add matte lamination', 'Teal').goal).toBe('keep');
    expect(finishingOnly('Add matte lamination')).toBe(true);
    expect(finishingOnly('no lamination')).toBe(false);
    expect(readRevision('Navy instead', 'Teal').goal).toBe('switch');
  });
  it('finds the product, singular, plural or by a short name', () => {
    expect(productSaid('two mugs please')).toBe('mug');
    expect(productSaid('a t-shirt')).toBe('tee');
    expect(productSaid('shirts')).toBe('tee');
    expect(productSaid('business cards')).toBe('cards');
  });
  it('takes anything else by its own name', () => {
    expect(productSaid('Lanyard')).toBe('custom:Lanyard');
    expect(productSaid('two paper bags')).toBe('custom:Paper bags');
    expect(productSaid('3D keychain')).toBe('custom:3D keychain');
    expect(productSaid('<b>caps</b>')).toBe('custom:B caps b');
    expect(productSaid('40')).toBeUndefined();
    expect([productSaid('Banner'), productSaid('Mugs'), productSaid('tote bags')]).toEqual(['banner', 'mug', 'tote']);
    expect(() => encodeURIComponent(productSaid(`${'a'.repeat(23)}𠀀`)!)).not.toThrow();
    expect(productSaid('i really do not know what i want')).toBeUndefined();
  });
  it('rebuilds a custom item from its id, priced and drawn like any other', () => {
    const item = productOf('custom:Lanyard');
    expect([item.name, item.shape, item.stock]).toEqual(['Lanyard', 'banner', '']);
    expect(quote(item, 50).total).toBeGreaterThan(0);
    expect(productOf('custom:Keychain').shape).toBe('box');
    expect(productOf('custom:Hoodie').shape).toBe('tee');
  });
  it('finds an ink by name or shade', () => {
    expect(inkSaid('navy')).toBe('Navy');
    expect(inkSaid('lime green')).toBe('Lime');
    expect(inkSaid('hot pink')).toBe('Rose');
    expect(inkSaid('whatever')).toBeUndefined();
  });
  it('reads seconds and keeps them in range', () => {
    expect(secondsSaid('after 40 seconds')).toBe(40);
    expect(secondsSaid('900')).toBe(100);
    expect(secondsSaid('1')).toBe(5);
    expect(secondsSaid('soon')).toBeUndefined();
    expect(secondsSaid('1 minute')).toBe(60);
    expect(inkSaid('not teal')).toBeUndefined();
  });
  it('matches what the press did, and refuses to guess between two', () => {
    const options = [{ value: 'queued', label: 'It was only queued' }, { value: 'started', label: 'It had already started' }] as const;
    expect(pressSaid('queued', options)).toBe('queued');
    expect(pressSaid('already started', options)).toBe('started');
    expect(pressSaid('it', options)).toBeUndefined();
  });
});

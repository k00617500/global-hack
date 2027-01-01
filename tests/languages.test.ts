import { describe, expect, it } from 'vitest';
import { LANGUAGES, translated, words } from '../src/shop/languages.ts';

describe('languages', () => {
  it('offers the world’s languages and translates the menu words it has', () => {
    expect(LANGUAGES.length).toBeGreaterThan(150);
    for (const name of ['English', 'Filipino', 'Swedish', 'Spanish', 'Japanese']) expect(LANGUAGES).toContain(name);
    expect(words('Spanish')('Orders')).toBe('Pedidos');
    expect(words('Filipino')('What’s new')).toBe('Ano ang bago');
    expect(words('Zulu')('Orders')).toBe('Orders');
    expect(translated('Zulu')).toBe(false);
    expect(words('Spanish')('Ask Klərvoians')).toBe('Preguntar a Klərvoians');
    for (const odd of ['constructor', '__proto__']) expect(words(odd)('Orders')).toBe('Orders');
    for (const name of ['Filipino', 'Arabic', 'Hindi', 'Korean']) expect(words(name)('What’s new')).not.toBe('What’s new');
  });
});

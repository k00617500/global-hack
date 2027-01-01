import { describe, expect, it } from 'vitest';
import { geminiKeys } from '../server/router.ts';

describe('gemini keys', () => {
  it('reads one list or numbered names', () => {
    expect(geminiKeys({ GEMINI_API_KEY: 'a,b' })).toBe('a,b');
    expect(geminiKeys({ GEMINI_API_KEY1: 'a', GEMINI_API_KEY3: 'c' })).toBe('a,c');
    expect(geminiKeys({})).toBeUndefined();
  });
});

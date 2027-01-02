import { describe, expect, it } from 'vitest';
import { advise } from '../src/shop/advisory.ts';
import { onlyFinishing, readRevision } from '../src/shop/revise.ts';

const of = (text: string, stage: Parameters<typeof advise>[1] = 'printing') => advise(readRevision(text)!, stage, 80);

describe('advice on a change that is not an ink', () => {
  it('keeps printing for finishing work, and prices it once', () => {
    const a = of('Add matte lamination please');
    expect(a.verdict).toBe('carry-on');
    expect(a.cost).toBe(24);
    expect(a.minutes).toBe(10);
    expect(a.say).toContain('Keep printing');
  });
  it('still allows finishing on a job that is already printed', () => {
    expect(of('can you fold them', 'ready').verdict).toBe('carry-on');
  });
  it('sends anything that changes the sheet to its own run once the press has it', () => {
    const a = of('make it size A1 and add lamination');
    expect(a.verdict).toBe('split');
    expect(a.say).toContain('size A1');
    expect(a.say).toContain('lamination');
  });
  it('never suggests printing the whole job again', () => {
    expect(of('make it 100 copies').say).toContain('Only the extra 20');
    expect(of('make it 50 copies').say).toContain('cannot be made smaller');
    expect(of('rush please').say).toContain('Do not order it again');
    expect(of('make it size A1').say).toContain('not a replacement');
    expect(of('make it size A1', 'live').say).toContain('nothing else should be ordered');
    expect(of('make it 200 copies and add lamination', 'queued').cost).toBe(60);
  });
  it('lets a waiting job change in place', () => {
    expect(of('make it size A1', 'queued').verdict).toBe('adjust');
    expect(of('add lamination', 'queued').verdict).toBe('carry-on');
  });
  it('counts a custom item by its own name', () => {
    expect(readRevision('make it 50 lanyards', 'Lanyard')).toMatchObject({ quantity: 50 });
  });
  it('is not sure about a message that says more than the finishing', () => {
    expect(onlyFinishing('Add matte lamination please')).toBe(true);
    expect(onlyFinishing('Can you add lamination and use a new photo?')).toBe(false);
    expect(onlyFinishing('add delivery, I also need the date corrected to 5 May')).toBe(false);
    expect(onlyFinishing('no lamination')).toBe(false);
  });
  it('says nothing can be added once it has left the shop', () => {
    expect(of('add lamination', 'collected').verdict).toBe('closed');
  });
});

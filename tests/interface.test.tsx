import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { Landing } from '../src/pages/Landing.tsx';
import { installInterfaceSounds } from '../src/ui/Sound.tsx';

// Render the real landing components using their initial client snapshots, without a browser.
vi.mock('react', async (load) => ({
  ...await load<typeof import('react')>(),
  useSyncExternalStore: (_: unknown, read: () => unknown) => read(),
}));

it('keeps the actions, lab, sound and shop demo while removing the product picker from the hero', () => {
  vi.stubGlobal('document', {documentElement: {dataset: {theme:'dark'}}});
  try {
    const html = renderToStaticMarkup(<Landing onEnter={() => {}}/>);
    const hero = html.split('<header class="hero">')[1]?.split('</header>')[0];
    expect(hero).toContain('Change your mind.');
    expect(hero).toContain('href="#demo"');
    expect(hero).toContain('href="#new"');
    expect(hero).not.toMatch(/viewer|hero-shape|hero-tools|ink-picker|Night Market/);
    expect(html).toContain('Mute sound effects');
    expect(html).toContain('href="#lab"');
    expect(html).toContain('Ask Klərvoians');
  } finally { vi.unstubAllGlobals(); }
});

it('keeps hover quiet until interaction, limits rapid hover, respects mute and cleans up', () => {
  const events = new Map<string,(e:object)=>void>();
  const start = vi.fn();
  const param = {setValueAtTime:vi.fn(),linearRampToValueAtTime:vi.fn(),exponentialRampToValueAtTime:vi.fn()};
  class Context {
    currentTime = 0;
    state = 'running';
    createOscillator() { return {start,stop:vi.fn(),frequency:param,connect:()=>({connect:vi.fn()})}; }
    createGain() { return {gain:param}; }
  }
  class Button {
    closest(selector:string) { return selector.startsWith('button') ? this : null; }
    matches() { return false; }
  }
  const env = { AudioContext:Context, addEventListener:(key:string,fn:(e:object)=>void)=>events.set(key,fn),
    removeEventListener:(key:string)=>events.delete(key) };
  vi.stubGlobal('AudioContext', Context);
  vi.stubGlobal('Element', Button);
  vi.stubGlobal('document', env);
  vi.stubGlobal('window', env);
  vi.stubGlobal('localStorage',{getItem:()=>'off'});
  const cleanup=installInterfaceSounds();
  const emit=(type:string,timeStamp:number)=>events.get(type)!({type,timeStamp,pointerType:'mouse',target:new Button(),key:'latch.ui-sound'});
  try {
    emit('pointerover',0);
    expect(start).not.toHaveBeenCalled();
    emit('click',50);
    emit('pointerover',200);
    emit('pointerover',210);
    expect(start).toHaveBeenCalledTimes(2);
    emit('storage',300);
    emit('click',400);
    expect(start).toHaveBeenCalledTimes(2);
  } finally { cleanup(); vi.unstubAllGlobals(); }
  expect(events.size).toBe(0);
});

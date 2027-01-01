import { useEffect, useSyncExternalStore } from 'react';
import { Icon } from './Icon.tsx';

const KEY = 'latch.ui-sound';
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
function initial() {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}
let enabled = initial();
let audio: AudioContext | undefined;
const controls = 'button:not(:disabled), a[href], summary, select:not(:disabled), label:has(input:not(:disabled)), input:not(:disabled), textarea:not(:disabled), [role="button"], [role="tab"]';

// Short, non-musical transients. Nothing is downloaded or played before a user gesture.
function unlock() {
  if (!enabled || !window.AudioContext) return;
  try {
    audio ??= new AudioContext({ latencyHint: 'interactive' });
    if (audio.state !== 'running') void audio.resume().catch(() => {});
  } catch { /* Audio may be unavailable on a managed device. */ }
}
const cues = {
  over: [930, 540, .024, .014],
  tap: [790, 265, .050, .046],
  select: [580, 920, .062, .035],
  done: [520, 1040, .11, .036],
  alert: [370, 175, .12, .04],
  alarm: [880, 660, .16, .07],
} as const;
export function cue(name: keyof typeof cues) {
  if (!enabled || !audio || audio.state === 'closed' || document.hidden) return;
  const [from, to, duration, peak] = cues[name];
  // An alarm rings three times; everything else is heard once.
  for (let i = 0; i < (name === 'alarm' ? 3 : 1); i++) {
  const start = audio.currentTime + i * .26;
  const voice = audio.createOscillator();
  const envelope = audio.createGain();
  voice.type = 'sine';
  voice.frequency.setValueAtTime(from, start);
  voice.frequency.exponentialRampToValueAtTime(to, start + duration);
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(peak, start + .003);
  envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
  voice.connect(envelope).connect(audio.destination);
  voice.start(start);
  voice.stop(start + duration + .005);
  }
}

export function useInterfaceSounds() {
  useEffect(installInterfaceSounds, []);
}

export function installInterfaceSounds() {
    let lastHover = -Infinity;
    let lastTap = -Infinity;
    const find = (target: EventTarget | null) => target instanceof Element ? target.closest(controls) : null;
    const hover = (e: PointerEvent) => {
      if (!enabled || audio?.state !== 'running' || e.pointerType !== 'mouse' || e.buttons || e.timeStamp - lastHover < 115) return;
      const hit = find(e.target);
      if (!hit || hit === find(e.relatedTarget) || hit.closest('[aria-disabled=true]')) return;
      lastHover = e.timeStamp;
      cue('over');
    };
    const tap = (e: Event) => {
      const hit = find(e.target);
      if (!enabled || !hit || hit.closest('[data-sound], [aria-disabled=true]') || e.timeStamp - lastTap < 40) return;
      if (e.type === 'change' && !hit.matches('select,input[type=checkbox],input[type=range],input[type=radio],input[type=file]')) return;
      lastTap = e.timeStamp;
      unlock();
      cue(hit.matches('select,summary,[aria-pressed],[aria-current],[role=tab],input[type=radio],input[type=checkbox]') ? 'select' : 'tap');
    };
    const sync = (e: StorageEvent) => {
      if (e.key !== KEY) return;
      enabled = initial();
      listeners.forEach(fn => fn());
    };
    document.addEventListener('pointerdown', unlock, true);
    document.addEventListener('keydown', unlock, true);
    document.addEventListener('pointerover', hover, true);
    document.addEventListener('click', tap, true);
    document.addEventListener('change', tap, true);
    window.addEventListener('storage', sync);
    return () => {
      document.removeEventListener('pointerdown', unlock, true);
      document.removeEventListener('keydown', unlock, true);
      document.removeEventListener('pointerover', hover, true);
      document.removeEventListener('click', tap, true);
      document.removeEventListener('change', tap, true);
      window.removeEventListener('storage', sync);
    };
}

/** The same switch for the settings page. Every tab and every button follows it. */
export function useSound() {
  const on = useSyncExternalStore(subscribe, () => enabled);
  return [on, (next: boolean) => { if (next !== enabled) toggleSound(); }] as const;
}
function toggleSound() {
  enabled = !enabled;
  try { localStorage.setItem(KEY, enabled ? 'on' : 'off'); } catch { /* This visit only */ }
  listeners.forEach(fn => fn());
  if (enabled) { unlock(); cue('select'); }
}
export function SoundButton({ words = false }: { readonly words?: boolean }) {
  const on = useSyncExternalStore(subscribe, () => enabled);
  const label = on ? 'Mute sound effects' : 'Enable sound effects';
  return <button data-sound type="button" className={words ? '' : 'icon-button'} aria-label={label} title={label} onClick={toggleSound}>
    <Icon name={on ? 'speaker' : 'muted'} />{words && label}
  </button>;
}

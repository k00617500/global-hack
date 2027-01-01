import { useEffect, useRef, useState } from 'react';
import { speech } from '../shop/ask.ts';

export type Reading = 'idle' | 'loading' | 'playing';
/** How far the reading has got: which sentence, and how much of it. */
export interface Place { readonly line: number; readonly part: number }

const START: Place = { line: 0, part: 0 };
const PER_LETTER = 65; // Milliseconds, for a voice that does not report its own position.
const said = (line: string) => line.replaceAll('Klərvoians', 'Clairvoyance');
/** The most human of the voices this device has. */
const natural = (local: boolean) => {
  // Many natural voices are made on a company's servers. Words that must stay here only get a voice installed on the device.
  const english = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en') && (!local || v.localService));
  return english.find((v) => /natural|neural/i.test(v.name)) ?? english.find((v) => /google|online/i.test(v.name));
};

/**
 * Reads sentences aloud and says where it is, so a transcript and a picture can keep time with it. Gemini's
 * voice comes first and this device's own voice when Gemini cannot. A new text stops the old one.
 */
export function useReadAloud(lines: readonly string[], local = false) {
  const [state, setState] = useState<Reading>('idle');
  const [place, setPlace] = useState<Place>(START);
  const [device, setDevice] = useState(false);
  const turn = useRef(0);
  const audio = useRef<AudioContext | null>(null);
  const clock = useRef(0);
  const heard = useRef(new Map<string, AudioBuffer>());
  const text = lines.join(' ');
  // Chrome lists its voices late; asking early means they are there by the time Play is pressed.
  useEffect(() => { if (typeof speechSynthesis !== 'undefined') speechSynthesis.getVoices(); }, []);

  const hush = () => {
    turn.current += 1;
    window.clearInterval(clock.current);
    void audio.current?.close().catch(() => {});
    audio.current = null;
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
    setState('idle');
  };
  useEffect(() => () => { hush(); setPlace(START); }, [text]);

  const lengths = lines.map((l) => l.length + 1);
  const total = lengths.reduce((a, b) => a + b, 0);
  const before = (line: number) => lengths.slice(0, line).reduce((a, b) => a + b, 0);
  const at = (letters: number): Place => {
    let left = Math.max(0, letters);
    for (let line = 0; line < lengths.length; line++) {
      if (left < lengths[line]!) return { line, part: left / lengths[line]! };
      left -= lengths[line]!;
    }
    return { line: lengths.length - 1, part: 1 };
  };
  const finish = (mine: number) => {
    if (turn.current !== mine) return;
    window.clearInterval(clock.current);
    setPlace({ line: lengths.length - 1, part: 1 });
    setState('idle');
  };
  const withDevice = (mine: number) => {
    const voice = typeof speechSynthesis === 'undefined' ? undefined : natural(local) ?? (local ? speechSynthesis.getVoices().find((v) => v.localService) : undefined);
    // With no voice on the device itself, typed words are not spoken: the transcript keeps time on its own.
    const speaks = typeof speechSynthesis !== 'undefined' && (!local || !!voice);
    let since = performance.now();
    let current = -1;
    let spoke = false;
    if (speaks) {
      // One utterance a sentence: each one says when it starts, which keeps the transcript exact.
      lines.forEach((line, i) => {
        const u = new SpeechSynthesisUtterance(said(line));
        if (voice) u.voice = voice;
        u.onstart = () => { spoke = true; current = i; since = performance.now() - before(i) * PER_LETTER; };
        if (i === lines.length - 1) u.onend = () => finish(mine);
        speechSynthesis.speak(u);
      });
    }
    // Keeps time between those reports, and alone on a device with no voice at all.
    clock.current = window.setInterval(() => {
      const letters = (performance.now() - since) / PER_LETTER;
      setPlace(at(current < 0 ? letters : Math.min(letters, before(current + 1) - 1)));
      if (letters > total * (spoke ? 2 : 1)) finish(mine);
    }, 90);
    setDevice(true);
    setState('playing');
  };
  const play = async () => {
    hush();
    const mine = turn.current;
    setDevice(false);
    setPlace(START);
    // Words the visitor typed themselves never leave this device.
    if (local) { withDevice(mine); return; }
    setState('loading');
    try {
      // Made during the press itself, or the browser would keep it silent.
      const context = new AudioContext();
      audio.current = context;
      const buffer = heard.current.get(text) ?? (await context.decodeAudioData(await speech(said(text))));
      if (turn.current !== mine) return;
      heard.current.set(text, buffer);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.onended = () => finish(mine);
      const began = context.currentTime;
      source.start();
      clock.current = window.setInterval(() => setPlace(at(((context.currentTime - began) / buffer.duration) * total)), 90);
      setState('playing');
    } catch {
      if (turn.current === mine) withDevice(mine);
    }
  };
  return { state, place, device, play: () => void play(), stop: hush };
}

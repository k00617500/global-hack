import { useEffect, useState } from 'react';

const TICK_MS = 150;

/** A simulated clock that can be played, paused and scrubbed. */
export function usePlayback(start: number, end: number, initial: number) {
  const [now, setNow] = useState(initial);
  const [playing, setPlaying] = useState(false);
  const running = playing && now < end;

  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => setNow((value) => Math.min(value + 1, end)), TICK_MS);
    return () => clearInterval(timer);
  }, [running, end]);

  const seek = (value: number) => {
    setPlaying(false);
    setNow(Math.min(Math.max(value, start), end));
  };

  const toggle = () => {
    if (now >= end) {
      setNow(start);
      setPlaying(true);
      return;
    }
    setPlaying(!running);
  };

  return { now, running, seek, toggle };
}

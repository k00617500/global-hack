import { useState } from 'react';

const KEY = 'latch.look';
export interface Look { readonly size: 'normal' | 'large'; readonly calm: boolean }
const PLAIN: Look = { size: 'normal', calm: false };
let look = PLAIN;

function read(): Look {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Look> | null;
    return { size: v?.size === 'large' ? 'large' : 'normal', calm: v?.calm === true };
  } catch { return PLAIN; /* Storage is optional. */ }
}
function show() {
  const root = document.documentElement;
  root.dataset.size = look.size;
  if (look.calm) root.dataset.calm = ''; else delete root.dataset.calm;
}
export function startTheme() {
  look = read();
  show();
}
/** How this browser shows Klərvoians. It belongs to the device, not to a person. */
export function useLook() {
  const [value, set] = useState(look);
  const change = (next: Partial<Look>) => {
    look = { ...look, ...next };
    try { localStorage.setItem(KEY, JSON.stringify(look)); } catch { /* This visit only. */ }
    show();
    set(look);
  };
  return [value, change] as const;
}

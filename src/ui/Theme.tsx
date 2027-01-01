import { useState } from 'react';
import { Icon } from './Icon.tsx';

const KEY = 'latch.theme';
const isLight = () => document.documentElement.dataset.theme === 'light';
export function startTheme() {
  let light = false;
  try { light = localStorage.getItem(KEY) === 'light'; } catch { /* Storage is optional. Dark is the default. */ }
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
}
export function ThemeButton({ words }: { readonly words?: boolean }) {
  const [light, set] = useState(isLight);
  const flip = () => {
    const next = light ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(KEY, next); } catch { /* This visit only. */ }
    set(!light);
  };
  const label = light ? 'Dark theme' : 'Light theme';
  return <button type="button" className={words ? '' : 'icon-button'} aria-label={label} title={label} onClick={flip}><Icon name={light ? 'moon' : 'sun'} />{words && ` ${label}`}</button>;
}

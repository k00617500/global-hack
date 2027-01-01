import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Banner } from './Banner.tsx';
import { Icon, type IconName } from './Icon.tsx';

/** Where toasts go: the open dialog if there is one, because everything outside it is inert. */
let sheets: readonly HTMLElement[] = [];
const watchers = new Set<() => void>();
const setSheets = (next: readonly HTMLElement[]) => { sheets = next; watchers.forEach((f) => f()); };
const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };
const host = () => sheets.at(-1) ?? document.body;

/** A native dialog: focus stays inside, Escape closes it, and it returns focus where it came from. */
export function Sheet({ title, onClose, children, wide, note, icon = 'spark' }: { readonly icon?: IconName; readonly title: string; readonly onClose: () => void; readonly children: ReactNode; readonly wide?: boolean; readonly note?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  // Before paint, so a closing dialog gives its toasts back before anything tries to show them.
  useLayoutEffect(() => {
    const d = ref.current;
    if (!d) return;
    d.showModal();
    setSheets([...sheets, d]);
    return () => { d.close(); setSheets(sheets.filter((x) => x !== d)); };
  }, []);
  return (
    <dialog ref={ref} className="sheet" data-wide={wide || undefined} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onPointerDown={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="sheet-body"><Banner icon={icon} /><header><h2>{title}</h2><button type="button" className="icon-button" aria-label="Close" onClick={onClose}><Icon name="close" /></button></header>{note && <p className="sheet-note">{note}</p>}{children}</div>
    </dialog>
  );
}
export interface MenuItem { readonly label: string; readonly icon: IconName; readonly keys?: string; readonly off?: boolean; readonly danger?: boolean; readonly run: () => void }
export interface MenuAt { readonly x: number; readonly y: number; readonly items: readonly (MenuItem | null)[] }
/** The right-click menu. Arrow keys move, Escape closes, and it always stays on the screen. `null` draws a line. */
export function Menu({ at, onClose }: { readonly at: MenuAt; readonly onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const before = document.activeElement as HTMLElement | null;
    el.showPopover();
    const b = el.getBoundingClientRect();
    el.style.left = `${Math.max(8, Math.min(at.x, innerWidth - b.width - 8))}px`;
    el.style.top = `${Math.max(8, Math.min(at.y, innerHeight - b.height - 8))}px`;
    el.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true });
    const away = (e: Event) => { if (!el.contains(e.target as Node)) close.current(); };
    document.addEventListener('pointerdown', away, true);
    window.addEventListener('blur', away);
    return () => { document.removeEventListener('pointerdown', away, true); window.removeEventListener('blur', away); if (el.contains(document.activeElement) || document.activeElement === document.body) before?.focus({ preventScroll: true }); };
  }, [at]);
  const key = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    const all = [...ref.current!.querySelectorAll<HTMLElement>('button:not(:disabled)')];
    const i = all.indexOf(document.activeElement as HTMLElement);
    const next = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (next !== undefined) { e.preventDefault(); all[(next + all.length) % all.length]?.focus(); }
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); onClose(); }
  };
  return (
    <div className="menu" ref={ref} role="menu" popover="manual" onKeyDown={key} onContextMenu={(e) => e.preventDefault()}>
      {at.items.map((m, i) => (m ? <button key={m.label} type="button" role="menuitem" className={m.danger ? 'danger' : ''} disabled={m.off} onClick={() => { onClose(); m.run(); }}><Icon name={m.icon} size={16} />{m.label}{m.keys && <kbd>{m.keys}</kbd>}</button> : <hr key={`line${i}`} />))}
    </div>
  );
}
interface Toast { readonly id: number; readonly text: string; readonly icon: IconName; readonly go?: (() => void) | undefined }
const Say = createContext<(text: string, icon?: IconName, go?: () => void) => void>(() => undefined);
export const useToast = () => useContext(Say);
let serial = 0;
export function Toasts({ children }: { readonly children: ReactNode }) {
  const [list, set] = useState<readonly Toast[]>([]);
  const place = useSyncExternalStore(watch, host);
  const box = useRef<HTMLDivElement>(null);
  // The top layer is the only place above a dialog's backdrop, and the last one opened wins.
  useEffect(() => {
    const el = box.current;
    if (!el?.isConnected || !el.showPopover) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (list.length) el.showPopover();
  }, [list, place]);
  const say = useCallback((text: string, icon: IconName = 'check', go?: () => void) => {
    const id = ++serial;
    set((l) => [...l.slice(-2), { id, text, icon, go }]);
    window.setTimeout(() => set((l) => l.filter((t) => t.id !== id)), 5200);
  }, []);
  return (
    <Say value={say}>{children}
      {createPortal(<div className="toasts" role="status" popover="manual" ref={box}>{list.map((t) => <div key={t.id} className="toast"><Icon name={t.icon} /><span>{t.text}</span>{t.go && <button type="button" onClick={t.go}>Open</button>}</div>)}</div>, place)}
    </Say>
  );
}

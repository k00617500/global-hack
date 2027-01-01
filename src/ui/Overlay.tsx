import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from './Icon.tsx';

/** Where toasts go: the open dialog if there is one, because everything outside it is inert. */
let sheets: readonly HTMLElement[] = [];
const watchers = new Set<() => void>();
const setSheets = (next: readonly HTMLElement[]) => { sheets = next; watchers.forEach((f) => f()); };
const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };
const host = () => sheets.at(-1) ?? document.body;

/** A native dialog: focus stays inside, Escape closes it, and it returns focus where it came from. */
export function Sheet({ title, onClose, children, wide }: { readonly title: string; readonly onClose: () => void; readonly children: ReactNode; readonly wide?: boolean }) {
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
      <div className="sheet-body"><header><h2>{title}</h2><button type="button" className="icon-button" aria-label="Close" onClick={onClose}><Icon name="close" /></button></header>{children}</div>
    </dialog>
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

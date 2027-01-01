import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon.tsx';
import { inkOf } from '../shop/catalog.ts';

export const inkFill = (ink: string): CSSProperties => {
  const [deep, mid, light] = inkOf(ink);
  return { background: `linear-gradient(135deg, ${deep}, ${mid} 55%, ${light})` };
};
export const Swatch = ({ ink }: { readonly ink: string }) => <i className="swatch" style={inkFill(ink)} aria-hidden="true" />;

export interface Option<T extends string = string> { readonly value: T; readonly label: string; readonly note?: string; readonly ink?: string; readonly icon?: IconName }

/** A listbox with the keyboard behaviour people expect from a native select. */
export function Select<T extends string>({ label, value, options, onChange }: {
  readonly label: string; readonly value: T; readonly options: readonly Option<T>[]; readonly onChange: (v: T) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: '', at: 0 });
  const chosen = options.findIndex((o) => o.value === value);
  const show = () => { setActive(Math.max(0, chosen)); setOpen(true); };
  const pick = (i: number) => { const o = options[i]; if (o) onChange(o.value); setOpen(false); };
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  useEffect(() => { if (open) box.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' }); }, [open, active]);
  const key = (e: KeyboardEvent) => {
    const move = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: options.length - 1 }[e.key];
    if (move !== undefined) {
      e.preventDefault();
      if (open) setActive(Math.max(0, Math.min(options.length - 1, move))); else show();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (open) pick(active); else show();
    } else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    else if (e.key === 'Tab') setOpen(false);
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at > 700 ? '' : typed.current.text) + e.key.toLowerCase(), at: now };
      const hit = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (hit >= 0) { if (open) setActive(hit); else onChange(options[hit]!.value); }
    }
  };
  const face = (o: Option<T> | undefined) => o && <>{o.ink && <Swatch ink={o.ink} />}{o.icon && <Icon name={o.icon} />}<span>{o.label}</span></>;
  return (
    <div className="field select" ref={box}>
      <span className="field-label" id={`${id}l`}>{label}</span>
      <button type="button" className="select-button" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}b`} aria-labelledby={`${id}l ${id}v`}
        aria-activedescendant={open ? `${id}o${active}` : undefined} onClick={() => (open ? setOpen(false) : show())} onKeyDown={key}>
        <span className="select-value" id={`${id}v`}>{face(options[chosen])}</span><Icon name="down" size={16} />
      </button>
      {open && <ul className="select-list" role="listbox" id={`${id}b`} aria-labelledby={`${id}l`}>
        {options.map((o, i) => (
          <li key={o.value} id={`${id}o${i}`} data-i={i} role="option" aria-selected={o.value === value} data-active={i === active || undefined}
            onPointerMove={() => setActive(i)} onClick={() => pick(i)}>
            {face(o)}{o.note && <small>{o.note}</small>}{o.value === value && <Icon name="check" size={15} />}
          </li>))}
      </ul>}
    </div>
  );
}

/** The second click of a double-click is not a second decision. */
export const once = (act: () => void) => (e: { readonly detail: number }) => { if (e.detail < 2) act(); };
/** Each digit has its own window and rolls to its new value, like a counter on a press. */
export function NumberField({ label, value, min, max, step, onChange, note }: {
  readonly label: string; readonly value: number; readonly min: number; readonly max: number; readonly step: number; readonly onChange: (n: number) => void; readonly note?: string;
}) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const cells = String(max).length;
  const shown = (text ?? String(value)).padStart(cells, ' ');
  const settle = (n: number) => Math.max(min, Math.min(max, min + Math.round((n - min) / step) * step));
  const change = (n: number) => { setText(null); onChange(settle(n)); };
  const commit = () => { if (text !== null) change(Number(text) || min); };
  return (
    <div className="field number">
      <label className="field-label" htmlFor={id}>{label}</label>
      <div className="number-row">
        <button type="button" aria-label={`Less ${label.toLowerCase()}`} disabled={value <= min} onClick={() => change(value - step)}><Icon name="minus" /></button>
        <div className="digits" data-editing={text !== null || undefined}>
          {[...shown].map((d, i) => <span key={i} className="digit" data-empty={d === ' ' || undefined} aria-hidden="true"><b style={{ transform: `translateY(${d === ' ' ? 0 : (-(Number(d) + 1) * 100) / 11}%)` }}>{'\u00a00123456789'.split('').map((n) => <i key={n}>{n}</i>)}</b></span>)}
          <input id={id} inputMode="numeric" autoComplete="off" value={text ?? value} aria-describedby={note ? `${id}n` : undefined}
            onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, cells))} onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { commit(); e.currentTarget.select(); }
              if (e.key === 'ArrowUp') { e.preventDefault(); change((Number(text) || value) + step); }
              if (e.key === 'ArrowDown') { e.preventDefault(); change((Number(text) || value) - step); }
            }} />
        </div>
        <button type="button" aria-label={`More ${label.toLowerCase()}`} disabled={value >= max} onClick={() => change(value + step)}><Icon name="plus" /></button>
      </div>
      {note && <small id={`${id}n`}>{note}</small>}
    </div>
  );
}

export function TextField({ label, value, onChange, max = 60, area, autoFocus }: {
  readonly label: string; readonly value: string; readonly onChange: (v: string) => void; readonly max?: number; readonly area?: boolean; readonly autoFocus?: boolean;
}) {
  const id = useId();
  const shared = { id, value, maxLength: max, placeholder: ' ', autoFocus, autoComplete: 'off' } as const;
  return (
    <div className="field text" data-area={area || undefined}>
      {area ? <textarea {...shared} rows={3} onChange={(e) => onChange(e.target.value)} /> : <input {...shared} onChange={(e) => onChange(e.target.value)} />}
      <label htmlFor={id}>{label}</label>
      {value.length > max * 0.7 && <small>{max - value.length} left</small>}
    </div>
  );
}

/** One choice from a few, with a thumb that slides to it. */
export function Segments<T extends string>({ label, value, options, onChange }: {
  readonly label: string; readonly value: T; readonly options: readonly Option<T>[]; readonly onChange: (v: T) => void;
}) {
  const name = useId();
  const at = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <fieldset className="segments" style={{ '--n': options.length, '--at': at } as CSSProperties}>
      <legend className="sr-only">{label}</legend>
      <span className="thumb" aria-hidden="true" />
      {options.map((o) => <label key={o.value}><input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} /><span>{o.icon && <Icon name={o.icon} size={16} />}{o.label}</span></label>)}
    </fieldset>
  );
}
export function InkPicker({ label, value, inks, onChange }: { readonly label: string; readonly value: string; readonly inks: readonly string[]; readonly onChange: (v: string) => void }) {
  const name = useId();
  return (
    <fieldset className="ink-picker"><legend><span className="field-label">{label}</span> <b>{value}</b></legend>
      <div>{inks.map((i) => <label key={i} title={i}><input type="radio" name={name} checked={i === value} onChange={() => onChange(i)} aria-label={i} /><Swatch ink={i} /></label>)}</div>
    </fieldset>
  );
}
export function Toggle({ label, note, on, onChange }: { readonly label: string; readonly note?: string; readonly on: boolean; readonly onChange: (v: boolean) => void }) {
  return <label className="toggle"><span><b>{label}</b>{note && <small>{note}</small>}</span><input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} /><i aria-hidden="true" /></label>;
}

/** Four digit windows and a keypad. Typing works too. */
export function PinPad({ label, busy, error, onDone }: { readonly label: string; readonly busy: boolean; readonly error: string; readonly onDone: (pin: string) => void }) {
  const [pin, setPin] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const set = (next: string) => {
    if (busy) return;
    const clean = next.replace(/\D/g, '').slice(0, 4);
    setPin(clean);
    if (clean.length === 4 && clean !== pin) onDone(clean);
  };
  useEffect(() => { if (error) { setPin(''); } }, [error]);
  useEffect(() => { input.current?.focus({ preventScroll: true }); }, [label, busy]);
  return (
    <div className="pin" data-error={!!error || undefined} data-busy={busy || undefined}>
      <div className="pin-cells">
        {[0, 1, 2, 3].map((i) => <span key={i} data-on={pin.length > i || undefined} data-next={pin.length === i || undefined} aria-hidden="true" />)}
        <input ref={input} type="password" inputMode="numeric" autoComplete="off" aria-label={label} aria-invalid={!!error} value={pin} disabled={busy} onChange={(e) => set(e.target.value)} />
      </div>
      <p className="pin-note" role="alert">{busy ? 'Checking' : error}</p>
      <div className="keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => <button key={n} type="button" onClick={() => set(pin + n)}>{n}</button>)}
        <span /><button type="button" onClick={() => set(pin + '0')}>0</button>
        <button type="button" aria-label="Delete last digit" onClick={() => setPin(pin.slice(0, -1))}><Icon name="back" /></button>
      </div>
    </div>
  );
}
export const Empty = ({ icon, title, children }: { readonly icon: IconName; readonly title: string; readonly children?: ReactNode }) => (
  <div className="empty"><Icon name={icon} size={34} /><h3>{title}</h3>{children}</div>
);

import { useId, type ReactNode } from 'react';
import { Segments, Select } from '../ui/fields.tsx';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { retext } from './render.ts';
import { align, fitTo, MIN, reorder, warped, type Edge, type Layer, type Scene } from './scene.ts';
import { COLOURS, FONTS } from './starters.ts';

export type Mode = 'size' | 'warp' | 'crop';
export type Edit = (f: (s: Scene) => Scene, tag?: string) => void;

function Slider({ label, value, min, max, step = 0.01, show, onChange }: { readonly label: string; readonly value: number; readonly min: number; readonly max: number; readonly step?: number; readonly show: (n: number) => string; readonly onChange: (n: number) => void }) {
  const id = useId();
  return <div className="slider"><label htmlFor={id}>{label}</label><output htmlFor={id}>{show(value)}</output><input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} /></div>;
}
export function Colour({ label, value, clear, onChange }: { readonly label: string; readonly value: string; readonly clear?: string; readonly onChange: (v: string) => void }) {
  return (
    <div className="colour" role="group" aria-label={label}><span className="field-label">{label}</span>
      <div>{clear && <button type="button" className="chip-colour none" aria-pressed={!value} aria-label={clear} title={clear} onClick={() => onChange('')} />}
        {COLOURS.map((c) => <button key={c} type="button" className="chip-colour" style={{ background: c }} aria-pressed={value === c} aria-label={c} onClick={() => onChange(c)} />)}
        <input type="color" aria-label={`${label}, any colour`} value={value || '#ffffff'} onChange={(e) => onChange(e.target.value)} /></div></div>
  );
}
const pct = (n: number) => `${Math.round(n * 100)}%`;
const Tool = ({ icon, label, onClick, on }: { readonly icon: IconName; readonly label: string; readonly onClick: () => void; readonly on?: boolean }) => <button type="button" className="icon-button" aria-label={label} title={label} aria-pressed={on} onClick={onClick}><Icon name={icon} /></button>;
const Group = ({ title, children }: { readonly title: string; readonly children: ReactNode }) => <section className="tool-group"><h3>{title}</h3>{children}</section>;

/** Everything that can be changed about the chosen layer. */
export function LayerPanel({ scene, layer, mode, onMode, edit, onCutOut, onCopy, onDelete, busy }: {
  readonly scene: Scene; readonly layer: Layer; readonly mode: Mode; readonly onMode: (m: Mode) => void; readonly edit: Edit; readonly onCutOut: () => void; readonly onCopy: () => void; readonly onDelete: () => void; readonly busy: boolean;
}) {
  const put = (next: Partial<Layer> | ((l: Layer) => Layer), tag = '') => edit((s) => ({ ...s, layers: s.layers.map((l) => (l.id !== layer.id ? l : typeof next === 'function' ? next(l) : { ...l, ...next } as Layer)) }), tag && `${tag}${layer.id}`);
  const edges: readonly (readonly [Edge, string])[] = [['left', 'Left'], ['centreX', 'Centre'], ['right', 'Right'], ['top', 'Top'], ['centreY', 'Middle'], ['bottom', 'Bottom']];
  return (
    <>
      {layer.kind === 'text' && <Group title="Text">
        <div className="field"><textarea className="text-edit" aria-label="Words" rows={2} maxLength={200} value={layer.text} onChange={(e) => { const text = e.target.value; put((l) => (l.kind === 'text' ? { ...retext(l, { text }), name: text.split('\n')[0]!.slice(0, 24) || 'Text' } : l), 'text'); }} /></div>
        <Select label="Font" value={layer.font} options={FONTS} onChange={(font) => put((l) => (l.kind === 'text' ? retext(l, { font }) : l))} />
        <div className="row"><Segments label="Weight" value={String(layer.weight)} options={[{ value: '400', label: 'Regular' }, { value: '800', label: 'Bold' }]} onChange={(w) => put((l) => (l.kind === 'text' ? retext(l, { weight: Number(w) }) : l))} />
          <Segments label="Lines" value={layer.align} options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Mid' }, { value: 'right', label: 'Right' }]} onChange={(a) => put({ align: a })} /></div>
        <Colour label="Colour" value={layer.fill} onChange={(fill) => put({ fill }, 'fill')} /></Group>}
      {layer.kind === 'shape' && <Group title={layer.name}>
        <Colour label="Fill" value={layer.fill} onChange={(fill) => put({ fill }, 'fill')} />
        <Slider label="Outline" value={layer.lineWidth} min={0} max={60} step={1} show={String} onChange={(lineWidth) => put({ lineWidth }, 'line')} />
        {layer.lineWidth > 0 && <Colour label="Outline colour" value={layer.line} onChange={(line) => put({ line }, 'stroke')} />}
        {layer.shape === 'rect' && <Slider label="Round corners" value={layer.round} min={0} max={1} show={pct} onChange={(round) => put({ round }, 'round')} />}</Group>}
      {layer.kind === 'draw' && <Group title="Drawing"><Colour label="Colour" value={layer.fill} onChange={(fill) => put({ fill }, 'fill')} /><Slider label="Thickness" value={layer.size} min={2} max={80} step={1} show={String} onChange={(size) => put({ size }, 'size')} /></Group>}
      {layer.kind === 'image' && <Group title="Picture">
        <Slider label="Light" value={layer.light} min={0.3} max={1.8} show={pct} onChange={(light) => put({ light }, 'light')} />
        <Slider label="Contrast" value={layer.contrast} min={0.3} max={2} show={pct} onChange={(contrast) => put({ contrast }, 'contrast')} />
        <Slider label="Colour" value={layer.colour} min={0} max={2} show={pct} onChange={(colour) => put({ colour }, 'colour')} />
        <div className="row"><button type="button" disabled={busy} onClick={onCutOut}><Icon name="wand" /> {busy ? 'Working' : 'Remove plain background'}</button>
          {(layer.light !== 1 || layer.contrast !== 1 || layer.colour !== 1) && <button type="button" className="quiet" onClick={() => put({ light: 1, contrast: 1, colour: 1 })}>Reset</button>}</div></Group>}
      <Group title="Shape and place">
        <Segments label="Handles" value={mode} options={[{ value: 'size', label: 'Stretch' }, { value: 'warp', label: 'Warp' }, ...(layer.kind === 'image' ? [{ value: 'crop' as const, label: 'Crop' }] : [])]} onChange={onMode} />
        <p className="muted small">{{ size: 'Pull a corner to scale, a side to stretch. The top dot turns it.', warp: 'Pull each corner on its own.', crop: 'Pull the edges in to trim the picture.' }[mode]}</p>
        <div className="row">{(['fit', 'fill', 'stretch'] as const).map((how) => <button key={how} type="button" onClick={() => put((l) => fitTo(scene, l, how))}>{{ fit: 'Fit', fill: 'Fill', stretch: 'Stretch' }[how]}</button>)}{warped(layer) && <button type="button" className="quiet" onClick={() => put((l) => ({ ...l, bend: 0, warp: l.warp.map(() => ({ x: 0, y: 0 })) }))}>Undo warp</button>}</div>
        <Slider label="Bend" value={layer.bend} min={-1} max={1} show={pct} onChange={(bend) => put({ bend }, 'bend')} />
        <Slider label="Turn" value={layer.turn} min={-180} max={180} step={1} show={(n) => `${Math.round(n)}°`} onChange={(turn) => put({ turn }, 'turn')} />
        <Slider label="Opacity" value={layer.opacity} min={0.05} max={1} show={pct} onChange={(opacity) => put({ opacity }, 'opacity')} />
        <div className="sides">{(['w', 'h'] as const).map((k) => <label key={k}><span>{k === 'w' ? 'Width' : 'Height'}</span><input type="number" min={MIN} max={5000} value={Math.round(layer[k])} onChange={(e) => { const n = Number(e.target.value); if (n >= MIN && n <= 5000) put({ [k]: n }, k); }} /></label>)}</div>
        <div className="edges">{edges.map(([edge, label]) => <button key={edge} type="button" onClick={() => put((l) => align(scene, l, edge))}>{label}</button>)}</div>
        <div className="row tight"><Tool icon="flipX" label="Mirror left to right" on={layer.flipX} onClick={() => put({ flipX: !layer.flipX })} /><Tool icon="flipY" label="Mirror top to bottom" on={layer.flipY} onClick={() => put({ flipY: !layer.flipY })} />
          <Tool icon="front" label="Bring forward" onClick={() => edit((s) => reorder(s, layer.id, 'up'))} /><Tool icon="behind" label="Send backward" onClick={() => edit((s) => reorder(s, layer.id, 'down'))} />
          <Tool icon="copy" label="Duplicate" onClick={onCopy} /><Tool icon="trash" label="Delete" onClick={onDelete} /></div>
      </Group>
    </>
  );
}
const KIND = { image: 'image', text: 'text', draw: 'brush' } as const;
export const layerIcon = (l: Layer): IconName => (l.kind === 'shape' ? ({ rect: 'square', circle: 'circle', triangle: 'triangle', star: 'star' } as const)[l.shape] : KIND[l.kind]);
export function LayerList({ scene, sel, onPick, edit, onMenu }: { readonly scene: Scene; readonly sel: readonly string[]; readonly onPick: (id: string, more: boolean) => void; readonly edit: Edit; readonly onMenu: (id: string, x: number, y: number) => void }) {
  const put = (id: string, next: Partial<Layer>) => edit((s) => ({ ...s, layers: s.layers.map((l) => (l.id === id ? { ...l, ...next } as Layer : l)) }));
  return (
    <Group title="Layers">
      {scene.layers.length ? <ul className="layers" role="list">{[...scene.layers].reverse().map((l) => (
        <li key={l.id} data-on={sel.includes(l.id) || undefined} onContextMenu={(e) => { e.preventDefault(); onMenu(l.id, e.clientX, e.clientY); }}>
          <button type="button" aria-pressed={sel.includes(l.id)} onClick={(e) => onPick(l.id, e.shiftKey)}><Icon name={layerIcon(l)} size={16} /><span>{l.name}</span></button>
          <Tool icon={l.hidden ? 'eyeOff' : 'eye'} label={`${l.hidden ? 'Show' : 'Hide'} ${l.name}`} onClick={() => put(l.id, { hidden: !l.hidden })} /><Tool icon={l.locked ? 'lock' : 'unlock'} label={`${l.locked ? 'Unlock' : 'Lock'} ${l.name}`} onClick={() => put(l.id, { locked: !l.locked })} />
        </li>))}</ul> : <p className="muted small">Nothing here yet. Add a picture, words or a shape.</p>}
    </Group>
  );
}

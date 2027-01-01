import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { ACCEPT, designOf, imageLayer, openImage, savePng } from '../studio/files.ts';
import { useSteps } from '../studio/history.ts';
import { LayerList, LayerPanel, Colour, type Mode } from '../studio/Panel.tsx';
import { cutOut, flatten, imagesOf, paint, type Images } from '../studio/render.ts';
import { bounds, change, copyOf, drag, hit, outline, pull, readScene, reorder, repage, resize, stroke, toPage, trim, without, type Layer, type Point, type Scene } from '../studio/scene.ts';
import { COLOURS, FONTS, shapeLayer, STARTERS, textLayer } from '../studio/starters.ts';
import { AREAS, onSale, productOf } from '../shop/catalog.ts';
import { renameDesign, saveDesign } from '../shop/store.ts';
import { Select } from '../ui/fields.tsx';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { Menu, useToast, type MenuAt, type MenuItem } from '../ui/Overlay.tsx';
import { Viewer } from '../ui/Product.tsx';
import { useDesk } from './nav.tsx';

/** Marks what is on the computer's clipboard as layers from here. */
const MARK = 'latch-layers';
let held: readonly Layer[] = [];
/** Work that was not saved, kept for this visit. */
const drafts = new Map<string, { readonly scene: Scene; readonly name: string }>();
type Job = { readonly tag: string; readonly from: Point } & (
  | { readonly kind: 'move'; readonly layers: readonly Layer[] }
  | { readonly kind: 'handle'; readonly layer: Layer; readonly handle: string }
  | { readonly kind: 'box'; readonly keep: readonly string[] } | { readonly kind: 'line' });
const SIDES = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]] as const;
let serial = 0;

export function Studio() {
  const { db, me, place, go } = useDesk();
  const say = useToast();
  const [ref = 'new', start = '', back = ''] = (place.arg ?? '').split('~');
  const design = db.designs.find((d) => d.id === ref && d.owner === me.id && !d.retired);
  const key = `${me.id}/${design?.id ?? 'new'}`;
  const [product, setProduct] = useState(() => {
    const s = readScene(design?.scene);
    const same = s && onSale().find((p) => AREAS[p.shape][0] === s.w && AREAS[p.shape][1] === s.h);
    return start && (!s || back) ? productOf(start).id : (same ?? onSale()[0]!).id;
  });
  const { scene, edit, rest, undo, redo, canUndo, canRedo } = useSteps(() => {
    const [w, h] = AREAS[productOf(product).shape];
    const open = drafts.get(key)?.scene ?? readScene(design?.scene);
    if (open) return open.w === w && open.h === h ? open : repage(open, w, h);
    return { w, h, bg: '', layers: design ? [imageLayer({ w, h }, design.name, design.image, design.width, design.height, 1)] : [] };
  });
  const [name, setName] = useState(() => drafts.get(key)?.name ?? design?.name ?? 'My design');
  const [sel, setSel] = useState<readonly string[]>([]);
  const [mode, setMode] = useState<Mode>('size');
  const [brush, setBrush] = useState<{ readonly fill: string; readonly size: number } | null>(null);
  const [line, setLine] = useState<readonly Point[]>([]);
  const [box, setBox] = useState<{ readonly a: Point; readonly b: Point } | null>(null);
  const [guide, setGuide] = useState<{ readonly x?: number | undefined; readonly y?: number | undefined }>({});
  const [zoom, setZoom] = useState(1);
  const [room, setRoom] = useState({ w: 0, h: 0 });
  const [images, setImages] = useState<Images>(new Map());
  const [fonts, setFonts] = useState(0);
  const [shot, setShot] = useState<string>();
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const job = useRef<Job | null>(null);
  const hold = useRef<number | undefined>(undefined);

  const chosen = scene.layers.filter((l) => sel.includes(l.id));
  const one = chosen.length === 1 ? chosen[0] : undefined;
  const handles: Mode = mode === 'crop' && one?.kind !== 'image' ? 'size' : mode;
  const fit = Math.max(0.05, Math.min((room.w - 64) / scene.w, (room.h - 84) / scene.h));
  const scale = fit * zoom;

  useLayoutEffect(() => {
    const el = board.current!;
    const size = new ResizeObserver(() => setRoom({ w: el.clientWidth, h: el.clientHeight }));
    size.observe(el);
    return () => size.disconnect();
  }, []);
  useEffect(() => {
    const done = () => setFonts((n) => n + 1);
    document.fonts.addEventListener('loadingdone', done);
    for (const f of FONTS) for (const w of [400, 800]) void document.fonts.load(`${w} 40px ${f.value}`).catch(() => undefined);
    return () => document.fonts.removeEventListener('loadingdone', done);
  }, []);
  const sources = scene.layers.flatMap((l) => (l.kind === 'image' ? [l.src] : []));
  const wanted = `${sources.length}/${sources.map((s) => s.length + s.slice(-24)).join()}`;
  useEffect(() => {
    let live = true;
    void imagesOf(scene).then((m) => { if (live) setImages(m); });
    return () => { live = false; };
  }, [wanted]);
  useEffect(() => {
    const el = canvas.current;
    if (!el || !room.w) return;
    const frame = requestAnimationFrame(() => {
      const k = Math.min(devicePixelRatio, 2) * scale;
      const [w, h] = [Math.round(scene.w * k), Math.round(scene.h * k)];
      if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
      paint(el, scene, images, k);
    });
    return () => cancelAnimationFrame(frame);
  }, [scene, images, scale, room.w, fonts]);
  useEffect(() => {
    if (canUndo) drafts.set(key, { scene, name });
    let live = true;
    const t = window.setTimeout(() => void flatten(scene, 700).then((c) => { if (live) setShot(scene.layers.length || scene.bg ? c.toDataURL('image/webp', 0.8) : undefined); }), 450);
    return () => { live = false; window.clearTimeout(t); };
  }, [scene, name, key, canUndo]);
  useEffect(() => { board.current?.focus({ preventScroll: true }); }, []);

  const add = (layers: readonly Layer[]) => { edit((s) => ({ ...s, layers: [...s.layers, ...layers] })); setSel(layers.map((l) => l.id)); setMode('size'); setBrush(null); board.current?.focus({ preventScroll: true }); };
  const take = async (files: readonly File[]) => {
    for (const f of files) {
      try { const o = await openImage(f); add([imageLayer(scene, o.name, o.canvas.toDataURL('image/webp', 0.88), o.width, o.height)]); } catch (e) { say(e instanceof Error ? e.message : 'That image could not be used.', 'alert'); }
    }
  };
  const copy = (list: readonly Layer[]) => { if (list.length) held = list; };
  const paste = () => { const fresh = held.map((l) => copyOf(l, 24)); held = fresh; if (fresh.length) add(fresh); };
  const twin = (list: readonly Layer[]) => add(list.map((l) => copyOf(l, 24)));
  const drop = (ids: readonly string[]) => { edit((s) => without(s, ids)); setSel([]); };
  const pick = (id: string, more: boolean) => setSel((v) => (more ? (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]) : [id]));
  /** From the menu there is no paste event, so the computer's clipboard is asked for. The browser may say no. */
  const pasteAny = async () => {
    try {
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => t.startsWith('image/'));
        if (type) { const blob = await item.getType(type); await take([new File([blob], 'Pasted picture', { type })]); return; }
      }
    } catch { /* Not allowed: paste the layers copied here. */ }
    if (held.length) paste(); else say('Nothing to paste yet.', 'alert');
  };
  const copyAll = (list: readonly Layer[]) => { copy(list); void navigator.clipboard?.writeText(MARK).catch(() => undefined); };
  const wipe = async (l: Layer) => {
    if (l.kind !== 'image') return;
    setBusy(true);
    const src = await cutOut(l.src).catch(() => undefined);
    setBusy(false);
    if (src) edit((s) => change(s, [l.id], (x) => ({ ...x, src } as Layer))); else say('The edges of that picture are not one plain colour, so there is nothing safe to remove.', 'alert');
  };
  const openMenu = (x: number, y: number, list: readonly Layer[]) => {
    const ids = list.map((l) => l.id);
    const only = list.length === 1 ? list[0] : undefined;
    const each = (f: (l: Layer) => Layer) => edit((s) => change(s, ids, f));
    const items: (MenuItem | null)[] = list.length ? [
      { label: 'Cut', icon: 'cut', keys: 'Ctrl X', run: () => { copyAll(list); drop(ids); } }, { label: 'Copy', icon: 'copy', keys: 'Ctrl C', run: () => copyAll(list) }, { label: 'Paste', icon: 'paste', keys: 'Ctrl V', run: () => void pasteAny() },
      { label: 'Duplicate', icon: 'plus', keys: 'Ctrl D', run: () => twin(list) }, null,
      ...(only ? [{ label: 'Bring to front', icon: 'front' as const, run: () => edit((s) => reorder(s, only.id, 'front')) }, { label: 'Send to back', icon: 'behind' as const, run: () => edit((s) => reorder(s, only.id, 'back')) }] : []),
      { label: 'Mirror', icon: 'flipX', run: () => each((l) => ({ ...l, flipX: !l.flipX })) },
      ...(only ? [{ label: 'Warp corners', icon: 'warp' as const, run: () => setMode('warp') }] : []),
      ...(only?.kind === 'image' ? [{ label: 'Crop', icon: 'crop' as const, run: () => setMode('crop') }, { label: 'Remove plain background', icon: 'wand' as const, run: () => void wipe(only) }] : []),
      { label: list.every((l) => l.locked) ? 'Unlock' : 'Lock', icon: list.every((l) => l.locked) ? 'unlock' : 'lock', run: () => { const locked = !list.every((l) => l.locked); each((l) => ({ ...l, locked })); } }, null,
      { label: 'Delete', icon: 'trash', keys: 'Del', danger: true, run: () => drop(ids) },
    ] : [
      { label: 'Paste', icon: 'paste', keys: 'Ctrl V', run: () => void pasteAny() }, { label: 'Select all', icon: 'layers', keys: 'Ctrl A', off: !scene.layers.length, run: () => setSel(scene.layers.map((l) => l.id)) }, null,
      { label: 'Undo', icon: 'undo', keys: 'Ctrl Z', off: !canUndo, run: undo }, { label: 'Redo', icon: 'redo', keys: 'Ctrl Y', off: !canRedo, run: redo }, null,
      { label: 'Add a picture', icon: 'image', run: () => file.current?.click() }, { label: 'Add text', icon: 'text', run: () => add([textLayer(scene, 'Your words')]) },
      { label: 'Clear the page', icon: 'trash', danger: true, off: !scene.layers.length, run: () => drop(scene.layers.map((l) => l.id)) },
    ];
    setMenu({ x, y, items });
  };

  const spot = (e: { readonly clientX: number; readonly clientY: number }): Point => { const b = svg.current!.getBoundingClientRect(); return { x: ((e.clientX - b.left) / b.width) * scene.w, y: ((e.clientY - b.top) / b.height) * scene.h }; };
  const menuAt = (x: number, y: number) => {
    const under = hit(scene, spot({ clientX: x, clientY: y }));
    const list = under ? (sel.includes(under.id) ? chosen : [under]) : [];
    setSel(list.map((l) => l.id));
    openMenu(x, y, list);
  };
  const down = (e: PointerEvent) => {
    if (e.button !== 0 || job.current) return;
    const p = spot(e);
    const tag = `job${++serial}`;
    board.current!.setPointerCapture(e.pointerId);
    board.current!.focus({ preventScroll: true });
    if (e.pointerType === 'touch') { const { clientX, clientY } = e; hold.current = window.setTimeout(() => { job.current = null; setLine([]); setBox(null); menuAt(clientX, clientY); }, 560); }
    if (brush) { job.current = { kind: 'line', from: p, tag }; setLine([p]); return; }
    const handle = (e.target as Element).closest('[data-handle]')?.getAttribute('data-handle');
    if (handle && one) { job.current = { kind: 'handle', layer: one, handle, from: p, tag }; return; }
    const under = hit(scene, p);
    if (!under) { job.current = { kind: 'box', keep: e.shiftKey ? sel : [], from: p, tag }; if (!e.shiftKey) setSel([]); return; }
    const ids = e.shiftKey ? (sel.includes(under.id) ? sel.filter((x) => x !== under.id) : [...sel, under.id]) : sel.includes(under.id) ? sel : [under.id];
    setSel(ids);
    if (ids.length !== 1 || ids[0] !== one?.id) setMode('size');
    job.current = { kind: 'move', layers: scene.layers.filter((l) => ids.includes(l.id) && !l.locked), from: p, tag };
  };
  const move = (e: PointerEvent) => {
    const j = job.current;
    if (!j) return;
    const p = spot(e);
    if (Math.hypot(p.x - j.from.x, p.y - j.from.y) * scale > 6) window.clearTimeout(hold.current);
    if (j.kind === 'line') setLine((v) => (Math.hypot(p.x - v.at(-1)!.x, p.y - v.at(-1)!.y) * scale > 2 ? [...v, p] : v));
    else if (j.kind === 'box') setBox({ a: j.from, b: p });
    else if (j.kind === 'move') {
      const [dx, dy] = [p.x - j.from.x, p.y - j.from.y];
      if (!j.layers.length || Math.hypot(dx, dy) * scale < 3) return;
      const r = drag(scene, j.layers, dx, dy, e.altKey ? 0 : 7 / scale);
      setGuide({ x: r.guideX, y: r.guideY });
      edit((s) => change(s, j.layers.map((l) => l.id), (l) => r.layers.find((x) => x.id === l.id)!), j.tag);
    } else {
      const { layer, handle } = j;
      let next: Layer = layer;
      if (handle === 'turn') {
        const raw = (Math.atan2(p.y - layer.y, p.x - layer.x) * 180) / Math.PI + 90;
        const step = e.shiftKey ? 15 : 90;
        const near = Math.round(raw / step) * step;
        const turn = e.shiftKey || Math.abs(raw - near) < 3 ? near : raw;
        next = { ...layer, turn: turn > 180 ? turn - 360 : turn };
      } else if (handle.startsWith('c')) next = pull(layer, Number(handle.slice(1)), p);
      else {
        const [hx, hy] = handle.split(',').map(Number) as [number, number];
        next = handles === 'crop' && layer.kind === 'image' ? trim(layer, hx, hy, p) : resize(layer, hx, hy, p, !e.shiftKey);
      }
      edit((s) => change(s, [layer.id], () => next), j.tag);
    }
  };
  const up = () => {
    window.clearTimeout(hold.current);
    const j = job.current;
    job.current = null;
    setGuide({});
    rest();
    if (j?.kind === 'line' && brush && line.length) { const made = stroke(line, brush.fill, brush.size); edit((s) => ({ ...s, layers: [...s.layers, made] })); }
    if (j?.kind === 'box' && box) {
      const [l, r, t, b] = [Math.min(box.a.x, box.b.x), Math.max(box.a.x, box.b.x), Math.min(box.a.y, box.b.y), Math.max(box.a.y, box.b.y)];
      const inside = scene.layers.filter((x) => { if (x.hidden || x.locked) return false; const o = bounds([x]); return o.l < r && o.r > l && o.t < b && o.b > t; }).map((x) => x.id);
      setSel([...new Set([...j.keep, ...inside])]);
    }
    setLine([]);
    setBox(null);
  };
  const typing = (t: EventTarget) => t instanceof HTMLElement && !!t.closest('input:not([type="range"]), textarea, [role="combobox"]');
  const press = (e: KeyboardEvent) => {
    if (typing(e.target) || menu) return;
    const cmd = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    const by = ({ arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] } as Record<string, readonly [number, number]>)[k];
    const onBoard = e.target === board.current;
    if (cmd && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    else if (cmd && k === 'y') { e.preventDefault(); redo(); }
    else if (cmd && k === 's') { e.preventDefault(); void save(); }
    else if (cmd && k === 'd') { e.preventDefault(); if (chosen.length) twin(chosen); }
    else if (cmd && k === 'a') { e.preventDefault(); setSel(scene.layers.map((l) => l.id)); }
    else if ((k === 'delete' || k === 'backspace') && sel.length) { e.preventDefault(); drop(sel); }
    else if (k === 'escape') { setBrush(null); setSel([]); setMode('size'); }
    else if (by && sel.length && onBoard) { e.preventDefault(); const n = e.shiftKey ? 10 : 1; edit((s) => change(s, sel, (l) => (l.locked ? l : { ...l, x: l.x + by[0] * n, y: l.y + by[1] * n })), `nudge${sel.join()}`); }
    else if (!cmd && onBoard && (k === '[' || k === ']') && one) edit((s) => reorder(s, one.id, k === ']' ? 'up' : 'down'));
    else if (!cmd && onBoard && k === 't') { e.preventDefault(); add([textLayer(scene, 'Your words')]); }
    else if (!cmd && onBoard && k === 'b') setBrush(brush ? null : { fill: COLOURS[0], size: 14 });
  };
  const save = async () => {
    if (!scene.layers.length && !scene.bg) { say('Add something to the page first.', 'alert'); return; }
    setBusy(true);
    try {
      const clean = name.trim().slice(0, 40) || 'My design';
      let id = design?.id ?? '';
      if (design && !canUndo && design.scene) { if (clean !== design.name) renameDesign(design.id, clean); } else id = saveDesign({ ...await designOf(scene), name: clean, owner: me.id }, design?.id);
      drafts.delete(key);
      say('Design saved');
      if (back === 'order') go('new', id); else go('designs', id);
    } catch (e) { setBusy(false); say(e instanceof Error ? e.message : 'That was not saved.', 'alert'); }
  };
  const swap = (id: string) => { setProduct(id); const [w, h] = AREAS[productOf(id).shape]; if (w !== scene.w || h !== scene.h) edit((s) => repage(s, w, h)); };
  const tool = (icon: IconName, label: string, run: () => void, on?: boolean): ReactNode => <button type="button" aria-pressed={on} title={label} onClick={run}><Icon name={icon} size={20} /><span>{label}</span></button>;
  const r = 6.5 / scale;
  const dot = (p: Point, handle: string, round = false) => <g key={handle} data-handle={handle}><circle cx={p.x} cy={p.y} r={r * 2.6} fill="transparent" />{round ? <circle className="dot" cx={p.x} cy={p.y} r={r} /> : <rect className="dot" x={p.x - r * 0.85} y={p.y - r * 0.85} width={r * 1.7} height={r * 1.7} rx={r * 0.5} />}</g>;
  const points = (list: readonly Point[]) => list.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="studio" ref={root} onKeyDown={press}
      onCopy={(e) => { if (typing(e.target) || !chosen.length) return; e.preventDefault(); copy(chosen); e.clipboardData.setData('text/plain', MARK); }}
      onCut={(e) => { if (typing(e.target) || !chosen.length) return; e.preventDefault(); copy(chosen); e.clipboardData.setData('text/plain', MARK); drop(sel); }}
      onPaste={(e) => {
        if (typing(e.target)) return;
        e.preventDefault();
        const text = e.clipboardData.getData('text/plain');
        const files = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'));
        if (text === MARK) paste(); else if (files.length) void take(files); else if (text.trim()) add([textLayer(scene, text.trim().slice(0, 200))]);
      }}>
      <header className="studio-bar">
        <button type="button" className="icon-button" aria-label="Back without saving" title="Back. Your work is kept until you close this tab" onClick={() => (back === 'order' ? go('new', design?.id) : go('designs'))}><Icon name="back" /></button>
        <input className="studio-name" aria-label="Design name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        <div className="row tight"><button type="button" className="icon-button" aria-label="Undo" title="Undo" disabled={!canUndo} onClick={undo}><Icon name="undo" /></button><button type="button" className="icon-button" aria-label="Redo" title="Redo" disabled={!canRedo} onClick={redo}><Icon name="redo" /></button>
          <button type="button" className="icon-button" aria-label="Download as PNG" title="Download as PNG" disabled={!scene.layers.length} onClick={() => void savePng(scene, name).catch(() => say('This browser could not make the file.', 'alert'))}><Icon name="save" /></button>
          <button type="button" className="primary" disabled={busy} onClick={() => void save()}>{busy ? 'Saving' : back === 'order' ? 'Save and use' : 'Save'}</button></div>
      </header>
      <div className="studio-tools" role="toolbar" aria-label="Add">
        {tool('cursor', 'Select', () => setBrush(null), !brush)}{tool('image', 'Picture', () => file.current?.click())}{tool('text', 'Text', () => add([textLayer(scene, 'Your words')]))}
        {tool('square', 'Square', () => add([shapeLayer(scene, 'rect')]))}{tool('circle', 'Circle', () => add([shapeLayer(scene, 'circle', { fill: COLOURS[4] })]))}{tool('triangle', 'Triangle', () => add([shapeLayer(scene, 'triangle', { fill: COLOURS[9] })]))}{tool('star', 'Star', () => add([shapeLayer(scene, 'star', { fill: COLOURS[10] })]))}
        {tool('brush', 'Draw', () => { setBrush(brush ? null : { fill: COLOURS[0], size: 14 }); setSel([]); }, !!brush)}
        <input ref={file} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { void take([...(e.target.files ?? [])]); e.target.value = ''; }} />
      </div>
      <div className="studio-board" ref={board} tabIndex={0} role="application" aria-label="Design. Arrow keys move the chosen layer. Delete removes it." data-draw={!!brush || undefined} data-zoomed={zoom > 1 || undefined}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => { e.preventDefault(); menuAt(e.clientX, e.clientY); }}
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void take([...e.dataTransfer.files]); }}>
        <div className="sheet-of-paper" style={{ width: scene.w * scale, height: scene.h * scale }} data-clear={!scene.bg || undefined}>
          <canvas ref={canvas} />
          <svg ref={svg} viewBox={`0 0 ${scene.w} ${scene.h}`} aria-hidden="true">
            {guide.x !== undefined && <line className="guide" x1={guide.x} x2={guide.x} y1={0} y2={scene.h} />}{guide.y !== undefined && <line className="guide" y1={guide.y} y2={guide.y} x1={0} x2={scene.w} />}
            {chosen.map((l) => <polygon key={l.id} className="chosen" points={points(outline(l))} />)}
            {one && !one.locked && !one.hidden && !brush && (handles === 'warp'
              ? ([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const).map(([x, y], i) => dot(toPage(one, { x: (x + one.warp[i]!.x) * one.w, y: (y + one.warp[i]!.y) * one.h }), `c${i}`, true))
              : <>{SIDES.map(([x, y]) => dot(toPage(one, { x: (x * one.w) / 2, y: (y * one.h) / 2 }), `${x},${y}`))}{handles === 'size' && dot(toPage(one, { x: 0, y: -one.h / 2 - 28 / scale }), 'turn', true)}</>)}
            {line.length > 0 && brush && <polyline points={points(line)} fill="none" stroke={brush.fill} strokeWidth={brush.size} strokeLinecap="round" strokeLinejoin="round" />}
            {box && <rect className="marquee" x={Math.min(box.a.x, box.b.x)} y={Math.min(box.a.y, box.b.y)} width={Math.abs(box.a.x - box.b.x)} height={Math.abs(box.a.y - box.b.y)} />}
          </svg>
        </div>
        {!scene.layers.length && !scene.bg && <p className="studio-hint">Drop a picture here, or start from the tools.</p>}
      </div>
      <div className="studio-zoom pane"><button type="button" className="icon-button" aria-label="Zoom out" disabled={zoom <= 0.5} onClick={() => setZoom(zoom - 0.25)}><Icon name="minus" size={16} /></button><button type="button" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button><button type="button" className="icon-button" aria-label="Zoom in" disabled={zoom >= 4} onClick={() => setZoom(zoom + 0.25)}><Icon name="plus" size={16} /></button></div>
      <aside className="studio-side" onPointerUp={rest}>
        {brush ? <section className="tool-group"><h3>Brush</h3><Colour label="Colour" value={brush.fill} onChange={(fill) => setBrush({ ...brush, fill })} /><div className="slider"><label htmlFor="brush-size">Thickness</label><output>{brush.size}</output><input id="brush-size" type="range" min={2} max={80} value={brush.size} onChange={(e) => setBrush({ ...brush, size: Number(e.target.value) })} /></div><button type="button" onClick={() => setBrush(null)}>Done drawing</button></section>
          : one ? <LayerPanel scene={scene} layer={one} mode={handles} onMode={setMode} edit={edit} busy={busy} onCutOut={() => void wipe(one)} onCopy={() => twin([one])} onDelete={() => drop([one.id])} />
            : chosen.length > 1 ? <section className="tool-group"><h3>{chosen.length} layers chosen</h3><div className="row"><button type="button" onClick={() => twin(chosen)}><Icon name="copy" /> Duplicate</button><button type="button" className="danger" onClick={() => drop(sel)}><Icon name="trash" /> Delete</button></div></section>
              : <><section className="tool-group"><h3>On the product</h3><div className="studio-view"><Viewer shape={productOf(product).shape} ink="Graphite" label={name} image={shot} /></div><Select label="Made for" value={product} options={onSale().map((p) => ({ value: p.id, label: p.name }))} onChange={swap} /></section>
                <section className="tool-group"><h3>Page</h3><Colour label="Background" value={scene.bg} clear="No background" onChange={(bg) => edit((s) => ({ ...s, bg }), 'bg')} /></section>
                <section className="tool-group"><h3>Start from</h3><div className="starters">{STARTERS.map((t) => <button key={t.name} type="button" onClick={() => { const layers = t.make(scene); edit((s) => ({ ...s, bg: t.bg, layers })); setSel([]); }}>{t.name}</button>)}</div></section></>}
        <LayerList scene={scene} sel={sel} onPick={pick} edit={edit} onMenu={(id, x, y) => { const list = sel.includes(id) ? chosen : scene.layers.filter((l) => l.id === id); setSel(list.map((l) => l.id)); openMenu(x, y, list); }} />
      </aside>
      {menu && <Menu at={menu} onClose={() => setMenu(null)} />}
    </div>
  );
}

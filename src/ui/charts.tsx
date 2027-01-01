import { useId, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';

interface Row { readonly name: string; readonly cells: readonly string[] }
/** Every chart comes with its numbers, for people who cannot use the picture. */
export function Figure({ title, note, head, rows, children, legend }: {
  readonly title: string; readonly note?: string; readonly head: readonly string[]; readonly rows: readonly Row[]; readonly children: ReactNode; readonly legend?: ReactNode;
}) {
  const [table, set] = useState(false);
  return (
    <figure className="panel figure">
      <figcaption><div><h3>{title}</h3>{note && <p>{note}</p>}</div><button type="button" className="quiet" aria-pressed={table} onClick={() => set(!table)}>{table ? 'Chart' : 'Table'}</button></figcaption>
      {legend && !table && <div className="legend">{legend}</div>}
      {table ? <div className="table-scroll" tabIndex={0} role="region" aria-label={title}><table><thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.name}><th scope="row">{r.name}</th>{r.cells.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody></table></div> : children}
    </figure>
  );
}
interface TipState { readonly x: number; readonly i: number }
function useTip(count: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [tip, set] = useState<TipState | null>(null);
  const at = (i: number) => set({ i, x: (i + 0.5) / count });
  return { ref, tip, props: {
    onPointerMove: (e: PointerEvent) => { const b = ref.current!.getBoundingClientRect(); at(Math.max(0, Math.min(count - 1, Math.floor(((e.clientX - b.left) / b.width) * count)))); },
    onPointerLeave: () => set(null), onBlur: () => set(null), onFocus: () => at(count - 1), tabIndex: 0,
    onKeyDown: (e: React.KeyboardEvent) => {
      const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (by) { e.preventDefault(); at(Math.max(0, Math.min(count - 1, (tip?.i ?? count - 1) + by))); }
    },
  } };
}
const Tip = ({ tip, children }: { readonly tip: TipState; readonly children: ReactNode }) => (
  <div className="tip" role="status" style={{ left: `${Math.max(12, Math.min(88, tip.x * 100))}%` }}>{children}</div>
);

/** Past as thin bars, the forecast as a line inside its range. One axis, one unit. */
export function Outlook({ past, next, label, format }: {
  readonly past: readonly { readonly name: string; readonly value: number }[]; readonly next: readonly { readonly name: string; readonly mean: number; readonly low: number; readonly high: number }[];
  readonly label: string; readonly format: (n: number) => string;
}) {
  const id = useId();
  const n = past.length + next.length;
  const top = Math.max(1, ...past.map((p) => p.value), ...next.map((p) => p.high)) * 1.06;
  const { ref, tip, props } = useTip(n);
  const x = (i: number) => ((i + 0.5) / n) * 1000;
  const y = (v: number) => 240 - (v / top) * 232;
  const line = next.map((p, i) => `${i ? 'L' : 'M'}${x(past.length + i)} ${y(p.mean)}`).join('');
  const band = next.map((p, i) => `${i ? 'L' : 'M'}${x(past.length + i)} ${y(p.high)}`).join('') + [...next].reverse().map((p, i) => `L${x(n - 1 - i)} ${y(p.low)}`).join('') + 'Z';
  const old = tip && past[tip.i];
  const soon = tip && next[tip.i - past.length];
  return (
    <div className="plot" ref={ref} role="group" aria-label={label} {...props}>
      <svg viewBox="0 0 1000 240" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop className="grad-a" /><stop offset="1" className="grad-b" /></linearGradient></defs>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} className="grid-line" x1="0" x2="1000" y1={240 * f} y2={240 * f} />)}
        {past.map((p, i) => <rect key={p.name} x={x(i) - 1000 / n * 0.34} width={1000 / n * 0.68} y={y(p.value)} height={Math.max(1, 240 - y(p.value))} fill={`url(#${id})`} opacity={tip && tip.i !== i ? 0.5 : 1} />)}
        {next.length > 0 && <><path d={band} className="band" /><path d={line} className="line" vectorEffect="non-scaling-stroke" /></>}
        {tip && <line className="cross" x1={x(tip.i)} x2={x(tip.i)} y1="0" y2="240" vectorEffect="non-scaling-stroke" />}
      </svg>
      {tip && <Tip tip={tip}>{old ? <><b>{format(old.value)}</b><span>{old.name}</span></> : soon && <><b>{format(soon.mean)}</b><span>{soon.name}, likely {format(soon.low)} to {format(soon.high)}</span></>}</Tip>}
      <div className="axis"><span>{past[0]?.name}</span>{next.length > 0 && <span className="axis-now" style={{ left: `${(past.length / n) * 100}%` }}>Today</span>}<span>{next.at(-1)?.name ?? past.at(-1)?.name}</span></div>
    </div>
  );
}
/** A row of ticks that reads as texture first and as numbers when you touch it. */
export function Ticks({ values, names, label, format }: { readonly values: readonly number[]; readonly names: readonly string[]; readonly label: string; readonly format: (n: number) => string }) {
  const top = Math.max(1, ...values);
  const { ref, tip, props } = useTip(values.length);
  return (
    <div className="ticks" ref={ref} role="group" aria-label={label} {...props}>
      {values.map((v, i) => <i key={i} data-on={tip?.i === i || undefined} style={{ height: `${8 + (v / top) * 92}%` }} />)}
      {tip && <Tip tip={tip}><b>{format(values[tip.i]!)}</b><span>{names[tip.i]}</span></Tip>}
    </div>
  );
}
export function Bars({ rows, format }: { readonly rows: readonly { readonly name: string; readonly value: number; readonly was?: number; readonly icon?: ReactNode }[]; readonly format: (n: number) => string }) {
  const top = Math.max(1, ...rows.map((r) => Math.max(r.value, r.was ?? 0)));
  return (
    <ul className="bars" role="list">{rows.map((r) => (
      <li key={r.name} title={r.was === undefined ? undefined : `${format(r.was)} the month before`}>
        {r.icon}<span>{r.name}</span><div><i style={{ width: `${(r.value / top) * 100}%` }} />{r.was !== undefined && <u style={{ left: `${(r.was / top) * 100}%` }} />}</div><b>{format(r.value)}</b>
      </li>))}</ul>
  );
}
export function Heat({ grid, rows, cols, unit }: { readonly grid: readonly (readonly number[])[]; readonly rows: readonly string[]; readonly cols: readonly string[]; readonly unit: string }) {
  const top = Math.max(1, ...grid.flat());
  const [on, set] = useState<readonly [number, number] | null>(null);
  return (
    <div className="heat" style={{ '--cols': cols.length } as CSSProperties} onPointerLeave={() => set(null)}>
      {grid.map((row, r) => [<span key={`r${r}`}>{rows[r]}</span>, ...row.map((v, c) => <i key={`${r}-${c}`} style={{ '--v': v / top } as CSSProperties} data-on={on?.[0] === r && on[1] === c || undefined} onPointerEnter={() => set([r, c])} />)])}
      <span />{cols.map((c) => <small key={c}>{c}</small>)}
      <p>{on ? <><b>{grid[on[0]]![on[1]]} {unit}</b> {rows[on[0]]} at {cols[on[1]]}</> : <>Lighter to stronger: 0 to {top} {unit}</>}</p>
    </div>
  );
}
/** Share of orders whose press has started, by how long ago they were accepted. */
export function Steps({ points, max }: { readonly points: readonly { readonly at: number; readonly waiting: number }[]; readonly max: number }) {
  const { ref, tip, props } = useTip(60);
  const y = (w: number) => w * 180 + 6;
  const x = (s: number) => (Math.min(s, max) / max) * 1000;
  let d = `M0 ${y(1)}`;
  for (const p of points) { if (p.at > max) break; d += `H${x(p.at)}V${y(p.waiting)}`; }
  const value = (s: number) => 1 - (points.findLast((p) => p.at <= s)?.waiting ?? 1);
  const at = tip ? tip.x * max : 0;
  return (
    <div className="plot short" ref={ref} role="group" aria-label="Chance the press has started, by waiting time" {...props}>
      <svg viewBox="0 0 1000 192" preserveAspectRatio="none" aria-hidden="true">
        {[0, 0.5, 1].map((f) => <line key={f} className="grid-line" x1="0" x2="1000" y1={y(f)} y2={y(f)} />)}
        <path className="band" d={`${d}H1000V${y(1)}H0Z`} /><path className="line" d={`${d}H1000`} vectorEffect="non-scaling-stroke" />
        {tip && <line className="cross" x1={tip.x * 1000} x2={tip.x * 1000} y1="0" y2="192" vectorEffect="non-scaling-stroke" />}
      </svg>
      {tip && <Tip tip={tip}><b>{Math.round(value(at) * 100)}% started</b><span>{Math.round(at)} s after accepting</span></Tip>}
      <div className="axis"><span>0 s</span><span>{Math.round(max / 60)} min</span></div>
    </div>
  );
}
export function Ring({ left, total, children }: { readonly left: number; readonly total: number; readonly children?: ReactNode }) {
  const share = Math.max(0, Math.min(1, left / total));
  return (
    <span className="ring" data-hot={left > 0 && left <= 30 || undefined}>
      <svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20" /><circle cx="24" cy="24" r="20" pathLength={1} strokeDasharray={`${share} 1`} /></svg><b>{children}</b>
    </span>
  );
}

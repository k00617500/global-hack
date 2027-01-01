import { useMemo } from 'react';
import { logoBox, qrMatrix } from '../shop/ticket.ts';

/** Always dark on white, in both themes, because cameras need the contrast. */
export function Qr({ text, label }: { readonly text: string; readonly label: string }) {
  const { n, path, box } = useMemo(() => {
    const m = qrMatrix(text);
    const hole = logoBox(m.length);
    const inside = (v: number) => v >= hole.from && v < hole.from + hole.size;
    return { n: m.length, box: hole, path: m.map((row, y) => row.map((on, x) => (on && !(inside(x) && inside(y)) ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('') };
  }, [text]);
  const s = (box.size - 1) / 64;
  return (
    <svg className="qr" viewBox={`-3 -3 ${n + 6} ${n + 6}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect x="-3" y="-3" width={n + 6} height={n + 6} fill="#fff" /><path d={path} fill="#06191c" />
      <g transform={`translate(${box.from + 0.5} ${box.from + 0.5}) scale(${s})`} fill="#008f80" shapeRendering="geometricPrecision"><path d="M8 8H38V26H26V38H8Z" /><path d="M56 56H26V44H38L44 38V26H56Z" /></g>
    </svg>
  );
}

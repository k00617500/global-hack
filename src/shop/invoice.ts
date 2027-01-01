import { money, SHOP, productOf, termsOf } from './catalog.ts';
import { BUILT_NAMES } from './built.ts';
import { logoBox, qrMatrix } from './ticket.ts';
import type { Order } from './types.ts';

export function invoiceLines(order: Order) {
  const product = productOf(order.product);
  const q = termsOf(order);
  return { number: `INV-${order.id.slice(3)}`, product, rows: [
    { text: `${order.quantity} × ${product.name}, ${order.ink}`, note: q.off ? `${product.note}. ${Math.round(q.off * 100)}% volume price` : product.note, each: q.unit, total: Math.round(q.unit * order.quantity * 100) / 100 },
    { text: 'Press setup', note: 'Charged once per run', each: q.setup, total: q.setup },
  ], total: order.total };
}
/** PDF strings are WinAnsi: escape what has meaning and replace what the built-in font cannot draw. */
const pdfText = (s: string) => s.replaceAll('×', 'x').replaceAll('ə', 'e').replace(/[^\x20-\x7e\xa0-\xff]/g, '?').replace(/[\\()]/g, '\\$&')
  .replace(/[\xa0-\xff]/g, (c) => `\\${c.charCodeAt(0).toString(8)}`);

/** A real one-page PDF, written by hand so the app needs no PDF library. */
export function invoicePdf(order: Order, customer: string, link: string, shop = SHOP): Blob {
  const { number, rows, total } = invoiceLines(order);
  const out: string[] = [];
  const text = (x: number, y: number, size: number, s: string, bold = false, grey = 0.08) =>
    out.push(`BT /${bold ? 'B' : 'R'} ${size} Tf ${grey} g ${x} ${y} Td (${pdfText(s)}) Tj ET`);
  const date = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  for (let i = 0; i < 60; i++) {
    const t = i / 59;
    out.push(`${(0.02 + 0.05 * t).toFixed(3)} ${(0.25 + 0.6 * t).toFixed(3)} ${(0.3 + 0.42 * t).toFixed(3)} rg ${(i * 9.92).toFixed(2)} 812 10.2 30 re f`);
  }
  text(48, 752, 22, shop.name, true); text(48, 734, 10, `${shop.address ? `${shop.address}. ` : ''}Demo only, not a real invoice.`, false, 0.4);
  text(400, 752, 18, number, true); text(400, 734, 10, `Issued ${date(order.created)}`, false, 0.4);
  text(48, 690, 9, 'Billed to', false, 0.4); text(48, 674, 13, customer, true);
  text(220, 690, 9, 'Order', false, 0.4); text(220, 674, 13, order.id, true);
  text(400, 690, 9, 'Needed by', false, 0.4); text(400, 674, 13, date(order.due), true);
  let y = 622;
  for (const r of rows) {
    out.push(`0.88 G 48 ${y + 22} m 547 ${y + 22} l S`);
    text(48, y, 12, r.text, true); text(48, y - 15, 9, r.note, false, 0.4);
    text(400, y, 11, money(r.each)); text(480, y, 11, money(r.total), true);
    y -= 52;
  }
  out.push(`0.1 G 48 ${y + 22} m 547 ${y + 22} l S`);
  text(400, y - 2, 12, 'Total', true); text(470, y - 4, 16, money(total), true);
  text(400, y - 22, 9, order.paid ? 'Paid (simulated)' : 'Due on collection (simulated)', false, 0.4);
  const qr = qrMatrix(link);
  const cell = 132 / qr.length;
  const box = logoBox(qr.length);
  const hole = (v: number) => v >= box.from && v < box.from + box.size;
  out.push('0.02 0.1 0.12 rg');
  qr.forEach((row, r) => row.forEach((on, c) => {
    if (on && !(hole(r) && hole(c))) out.push(`${(48 + c * cell).toFixed(2)} ${(210 - (r + 1) * cell).toFixed(2)} ${cell.toFixed(2)} ${cell.toFixed(2)} re f`);
  }));
  const s = (box.size * cell) / 28;
  const ox = 48 + box.from * cell + 2 * s;
  const oy = 210 - box.from * cell - 2 * s;
  const p = (x: number, yy: number) => `${(ox + x * s).toFixed(2)} ${(oy - yy * s).toFixed(2)}`;
  const path = (points: readonly (readonly [number, number])[]) => points.map(([x, yy], i) => `${p(x * 0.375, yy * 0.375)} ${i ? 'l' : 'm'}`).join(' ') + ' f';
  out.push(`0 0.55 0.49 rg ${path([[8, 8], [38, 8], [38, 26], [26, 26], [26, 38], [8, 38]])} ${path([[56, 56], [26, 56], [26, 44], [38, 44], [44, 38], [44, 26], [56, 26]])}`);
  text(200, 180, 11, 'Scan to see this order', true); text(200, 164, 9, 'Shows the order as it was when this invoice was made.', false, 0.4);
  out.push('0.88 G 48 66 m 547 66 l S');
  text(48, 50, 8, 'Built with', true, 0.4); text(48, 37, 8, BUILT_NAMES.join(', '), false, 0.4);
  const stream = out.join('\n');
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /R 5 0 R /B 6 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => { const o = pdf.length; pdf += `${i + 1} 0 obj\n${body}\nendobj\n`; return o; });
  const start = pdf.length;
  pdf += `xref\n0 7\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
}

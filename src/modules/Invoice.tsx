import { dayOf, nameOf } from '../shop/access.ts';
import { money, productOf, SHOP } from '../shop/catalog.ts';
import { invoiceLines, invoicePdf } from '../shop/invoice.ts';
import { inkNow, stageOf } from '../shop/run.ts';
import { ticketLink } from '../shop/ticket.ts';
import type { Order } from '../shop/types.ts';
import { Icon } from '../ui/Icon.tsx';
import { Mark } from '../ui/Mark.tsx';
import { Sheet, useToast } from '../ui/Overlay.tsx';
import { Qr } from '../ui/Qr.tsx';
import { useDesk } from './nav.tsx';

export const linkFor = (o: Order, now: number) => ticketLink({ id: o.id, label: o.label, product: productOf(o.product).shape, name: productOf(o.product).name, quantity: o.quantity, ink: inkNow(o, now), stage: stageOf(o, now), due: o.due, total: o.total, at: now });
export function downloadPdf(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
/** The invoice as it rides in the chat: one press saves the PDF. */
export function InvoiceAttachment({ id, onSaved }: { readonly id: string; readonly onSaved?: () => void }) {
  const { db } = useDesk();
  const order = db.orders.find((o) => o.id === id);
  if (!order) return null;
  const save = () => {
    const now = Date.now();
    const printed = { ...order, ink: inkNow(order, now) };
    const name = `${invoiceLines(printed).number}.pdf`;
    downloadPdf(new File([invoicePdf(printed, nameOf(db, order.customer), linkFor(order, now), db.shop ?? SHOP)], name, { type: 'application/pdf' }));
    onSaved?.();
  };
  return <button type="button" className="attached" onClick={save}><Icon name="file" /> <span><b>INV-{id.slice(3)}.pdf</b><small>{money(order.total)}, press to save</small></span> <Icon name="save" /></button>;
}
/** `now` is fixed when the invoice opens, so the code on screen, in the PDF and in the link all match. */
export function Invoice({ order, now, onClose }: { readonly order: Order; readonly now: number; readonly onClose: () => void }) {
  const { db } = useDesk();
  const say = useToast();
  const shop = db.shop ?? SHOP;
  const printed = { ...order, ink: inkNow(order, now) };
  const { number, rows, total } = invoiceLines(printed);
  const link = linkFor(order, now);
  const who = nameOf(db, order.customer);
  const pdf = () => new File([invoicePdf(printed, who, link, shop)], `${number}.pdf`, { type: 'application/pdf' });
  const save = () => {
    downloadPdf(pdf());
    say(`${number}.pdf saved`);
  };
  const share = async () => {
    const file = pdf();
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: number });
      else { await navigator.clipboard.writeText(link); say('Order link copied'); }
    } catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) say('This browser would not share it. Save the PDF instead.', 'alert'); }
  };
  return (
    <Sheet icon="file" title={number} onClose={onClose} wide>
      <div className="invoice">
        <div className="paper">
          <header><Mark size={34} /><div><b>{shop.name}</b>{shop.address && <small>{shop.address}</small>}</div><div><b>{number}</b><small>{dayOf(order.created)}</small></div></header>
          <dl><div><dt>Billed to</dt><dd>{who}</dd></div><div><dt>Order</dt><dd>{order.id}</dd></div><div><dt>Needed by</dt><dd>{dayOf(order.due)}</dd></div></dl>
          <table><thead><tr><th scope="col">Item</th><th scope="col">Each</th><th scope="col">Total</th></tr></thead><tbody>{rows.map((r) => <tr key={r.text}><th scope="row">{r.text}<small>{r.note}</small></th><td>{money(r.each)}</td><td>{money(r.total)}</td></tr>)}</tbody><tfoot><tr><th scope="row">{order.paid ? 'Paid (simulated)' : 'Due on collection'}</th><td /><td>{money(total)}</td></tr></tfoot></table>
          <small>Demo only. Not a real invoice or payment.</small>
        </div>
        <div className="stack"><Qr text={link} label={`Code for ${order.id}`} /><p className="muted small">Scan to see the order as it is right now.</p>
          <button type="button" className="primary" onClick={save}><Icon name="save" /> Save PDF</button><button type="button" onClick={() => void share()}><Icon name="share" /> Share</button></div>
      </div>
    </Sheet>
  );
}

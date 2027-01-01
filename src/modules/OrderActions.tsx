import { useState, type ReactNode } from 'react';
import type { Order, Stage } from '../shop/types.ts';
import { Icon } from '../ui/Icon.tsx';
import { InvoiceAttachment, linkFor } from './Invoice.tsx';

/** What people reach for after reading where the order is, kept right under it. */
export function OrderActions({ order, stage, step, canReorder, onReorder, onPrinter, onAsk }: {
  readonly order: Order; readonly stage: Stage; readonly step: ReactNode; readonly onAsk?: ((text: string) => void) | undefined;
  readonly canReorder: boolean; readonly onReorder: () => void; readonly onPrinter: () => void;
}) {
  const [copied, setCopied] = useState('');
  // Built on the press, so the ticket shows the order as it is now.
  const copy = async () => {
    try { await navigator.clipboard.writeText(linkFor(order, Date.now())); setCopied('Link copied'); }
    catch { setCopied('Copying was blocked. Use the code on this page.'); }
  };
  const message = () => {
    const box = document.querySelector<HTMLElement>('.order-main .composer input:not([type="file"])');
    box?.scrollIntoView({ block: 'center' });
    box?.focus({ preventScroll: true });
  };
  return (
    <section className="panel order-actions" data-in aria-label="Quick actions">
      <div className="row">
        {step}
        {stage !== 'queued' && stage !== 'cancelled' && <button type="button" onClick={onPrinter}><Icon name="press" /> Printer status</button>}
        {order.customer !== 'walk-in' && <button type="button" onClick={message}><Icon name="inbox" /> Send a message</button>}
        <button type="button" onClick={copy}><Icon name="copy" /> Copy tracking link</button>
        {canReorder && <button type="button" onClick={onReorder}><Icon name="plus" /> Order this again</button>}
      </div>
      {onAsk && <div className="row" role="group" aria-label="Ask for a change">
        <button type="button" onClick={() => onAsk('Add 10 more please')}>Add 10 more</button>
        <button type="button" onClick={() => onAsk('Add matte lamination please')}>Add matte lamination</button>
        <button type="button" onClick={message}>Change size or colour</button>
      </div>}
      {stage !== 'cancelled' && (stage !== 'ready' || canReorder) && <InvoiceAttachment id={order.id} />}
      <p className="muted small" role="status">{copied}</p>
    </section>
  );
}

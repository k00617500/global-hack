import { useEffect, useState } from 'react';
import { armedLeft, gateOf, nextAuto } from '../shop/plan.ts';
import { stageOf } from '../shop/run.ts';
import { advance, arm, assign, autoStart, change, disarm, isTest, sendTestOrder, useDb, useNow } from '../shop/store.ts';
import { once } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { PrinterStatus } from '../ui/PrinterStatus.tsx';

const WHERE = { queued: 'Waiting for the press', printing: 'Printing now', ready: 'Printed once, ready to collect', collected: 'Collected', cancelled: 'Cancelled before printing' } as const;

/** One real order, walked by hand: the customer sends it, the shop hands it on, the press prints it. */
export function PressTest({ onOpen }: { readonly onOpen: (id: string) => void }) {
  const db = useDb();
  const now = useNow();
  // The newest test order. It lives in the shop, so a reload carries on where it was.
  const order = db.orders.find(isTest);
  const stage = order && stageOf(order, now);
  const queued = stage === 'queued';
  const done = !order || stage === 'collected' || stage === 'cancelled';
  const left = order ? armedLeft(order, now) : undefined;
  const gate = order && queued ? gateOf(db, order, now) : undefined;
  // Only an invented customer's job can be finished from the start page.
  const busy = order && db.orders.find((o) => o.id !== order.id && o.customer.startsWith('demo-') && stageOf(o, now) === 'printing');
  const due = nextAuto(db, now);
  const ready = !!order && due?.order.id === order.id && due.inSeconds === 0 && left === 0;
  useEffect(() => { if (ready) autoStart(); }, [ready]);
  const step = !order || done ? 0 : queued ? (order.staff ? 2 : 1) : stage === 'printing' ? 2 : 1;
  const [watching, setWatching] = useState(false);
  const [failed, setFailed] = useState('');
  const send = () => { try { sendTestOrder(); setFailed(''); } catch (e) { setFailed(e instanceof Error ? e.message : 'That was not saved.'); } };
  const open = () => { location.hash = `#app/order/${order!.id}`; onOpen('demo-theo'); };
  return (
    <section className="press-test" id="print" aria-labelledby="print-title" data-reveal>
      <h2 id="print-title">Print a test order</h2>
      <p className="muted">Customer, then shop, then press. It is a real order in the demo shop, so you can check it in every screen.</p>
      <ol role="list">
        <li data-now={step === 0 || undefined}><small>1. Customer</small><h3>Mara orders 20 posters</h3>
          {done ? <button type="button" className="primary" onClick={once(send)}><Icon name="plus" /> {order ? 'Send another order' : 'Send order in Coral'}</button>
            : <div className="row"><button type="button" disabled={!queued || order.ink === 'Navy'} onClick={() => change(order.id, { kind: 'ink', ink: 'Navy' }, order.customer)}>Change to Navy</button><button type="button" className="quiet" disabled={!queued} onClick={() => change(order.id, { kind: 'cancel' }, order.customer)}>Cancel</button></div>}
        </li>
        <li data-now={step === 1 || undefined}><small>2. Shop</small><h3>Ines hands it to the press</h3>
          <button type="button" disabled={!queued || !!order?.staff} onClick={once(() => assign(order!.id, 'demo-theo', 'Theo Park'))}><Icon name="user" /> {order?.staff && !done ? 'Given to Theo' : 'Give to Theo'}</button>
        </li>
        <li data-now={step === 2 || undefined}><small>3. Press</small><h3>Theo prints it</h3>
          {stage === 'printing' ? <button type="button" className="primary" onClick={once(() => advance(order!.id, 'printing', 'Theo Park'))}><Icon name="check" /> Printed and checked</button>
            : stage === 'ready' ? <button type="button" className="primary" onClick={once(() => advance(order!.id, 'ready', 'Ines Valverde'))}><Icon name="check" /> Collected</button>
              : <button type="button" className="primary" disabled={!queued || !order?.staff || left !== undefined || gate?.verdict !== 'start'} onClick={once(() => { if (arm(order!.id, 'Theo Park')) setWatching(true); })}><Icon name="play" /> {left !== undefined && queued ? `Starting in ${left} s` : 'Print'}</button>}
          {queued && order?.staff && gate && gate.verdict !== 'start' && <p className="muted small">{gate.reason}</p>}
          {queued && busy && <button type="button" onClick={once(() => advance(busy.id, 'printing', 'Theo Park'))}>Finish {busy.label} first</button>}
          {left !== undefined && queued && <p className="muted small">A change from Mara now still stops the start.</p>}
        </li>
      </ol>
      {failed && <p className="error" role="alert">{failed}</p>}
      {order && <div className="press-test-now" aria-live="polite"><div><b>{order.id}, {order.ink}: {WHERE[stage as keyof typeof WHERE] ?? stage}</b><small className="muted">{order.notes.at(-1)?.text}</small></div><div className="row">{(stage === 'printing' || left !== undefined) && <button type="button" onClick={() => setWatching(true)}><Icon name="press" size={16} /> Printer status</button>}<button type="button" onClick={open}>Open this order <Icon name="arrow" size={16} /></button></div></div>}
      {order && watching && <PrinterStatus order={order} now={now} onClose={() => setWatching(false)} onCancel={() => disarm(order.id, 'Theo Park')} onChecked={() => { advance(order.id, 'printing', 'Theo Park'); }} />}
    </section>
  );
}

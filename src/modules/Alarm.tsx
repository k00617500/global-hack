import { useEffect, useRef } from 'react';
import type { Alert } from '../shop/plan.ts';
import { Icon } from '../ui/Icon.tsx';
import { Sheet } from '../ui/Overlay.tsx';
import { cue } from '../ui/Sound.tsx';

/** The screen for what cannot wait: it rings, says what is wrong, and takes you there. */
export function Alarm({ alerts, onOpen, onClose }: { readonly alerts: readonly Alert[]; readonly onOpen: (a: Alert) => void; readonly onClose: () => void }) {
  const ids = alerts.map((a) => a.id).join();
  // Rings when something is added, not when something is sorted out.
  const rung = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (alerts.some((a) => !rung.current.has(a.id))) cue('alarm');
    rung.current = new Set([...rung.current, ...alerts.map((a) => a.id)]);
  }, [ids]);
  return (
    <Sheet title={alerts.length === 1 ? 'Needs you now' : `${alerts.length} things need you now`} icon="bell" onClose={onClose}>
      <div className="alarm" role="alert">
        <div className="alarm-rings" aria-hidden="true"><i /><i /><i /><span><Icon name="bell" size={34} /></span></div>
        <ul role="list">{alerts.slice(0, 4).map((a) => (
          <li key={a.id}><button type="button" onClick={() => onOpen(a)}><Icon name={a.view === 'stock' ? 'stock' : 'alert'} size={18} /><span>{a.text}</span><Icon name="arrow" size={16} /></button></li>
        ))}</ul>
        {alerts.length > 4 && <p className="muted small">And {alerts.length - 4} more on your Today page.</p>}
        <button type="button" onClick={onClose}>Acknowledge</button>
      </div>
    </Sheet>
  );
}

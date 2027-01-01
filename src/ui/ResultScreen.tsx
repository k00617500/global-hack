import { useEffect, useRef, useState } from 'react';

export interface Outcome {
  /** Green when what the customer last asked for is what happened; white when it could not be. */
  readonly good: boolean;
  readonly title: string;
  readonly reason: string;
  readonly figures: readonly (readonly [string, string])[];
}

/** The end of a replay, on a black screen of its own. It opens each time the clock reaches the end. */
export function ResultScreen({ show, outcome, onAgain }: { readonly show: boolean; readonly outcome: Outcome; readonly onAgain: () => void }) {
  const [closed, setClosed] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const open = show && !closed;
  useEffect(() => { if (!show) setClosed(false); }, [show]);
  useEffect(() => {
    const d = ref.current;
    if (open && d && !d.open) d.showModal();
  }, [open]);
  if (!open) return null;
  return (
    <dialog ref={ref} className="result" data-good={outcome.good || undefined} aria-labelledby="result-title" onCancel={(e) => { e.preventDefault(); setClosed(true); }}>
      <div>
        <small>{outcome.good ? 'Decision held' : 'Decision held, change not possible'}</small>
        <h2 id="result-title">{outcome.title}</h2>
        <p>{outcome.reason}</p>
        <dl>{outcome.figures.map(([value, label]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <div className="row"><button type="button" className="primary" onClick={() => setClosed(true)} autoFocus>See the replay</button><button type="button" onClick={() => { setClosed(true); onAgain(); }}>Play again</button></div>
      </div>
    </dialog>
  );
}

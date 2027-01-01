import { useState } from 'react';
import { BRIEF_MESSAGE } from '../data/worlds.ts';
import { formatClock } from '../engine/clock.ts';
import { interpret } from '../engine/interpret.ts';

const PRESETS: ReadonlyArray<readonly [string, string]> = [
  ['The brief', BRIEF_MESSAGE],
  ['Stop at any cost', 'Stop, even if we miss the deadline.'],
  ['Change of heart', 'Keep red after all.'],
  ['Unclear', 'Maybe navy?'],
];

interface Props {
  readonly now: number;
  readonly sentAt: number;
  readonly message: string;
  readonly followUps: number;
  readonly lateReplyDisabled: boolean;
  readonly onChange: (text: string) => void;
  readonly onFollowUp: (text: string) => void;
  readonly onLateReply: () => void;
}

export function ProducerMessage(props: Props) {
  const { now, sentAt, message, followUps, lateReplyDisabled, onChange, onFollowUp, onLateReply } = props;
  const [followUp, setFollowUp] = useState('Stop, even if we miss the deadline.');
  const reading = interpret(message);

  return (
    <section className="producer" aria-labelledby="producer-title">
      <h2 id="producer-title">Producer’s message</h2>
      <label className="small muted" htmlFor="message">
        Arrives at {formatClock(sentAt)}. Edit it to test other wording.
      </label>
      <textarea id="message" rows={3} value={message} maxLength={280} onChange={(e) => onChange(e.target.value)} />
      <div className="presets">
        {PRESETS.map(([label, text]) => (
          <button key={label} type="button" aria-pressed={message === text} onClick={() => onChange(text)}>
            {label}
          </button>
        ))}
      </div>
      <p className="small muted">Read by fixed rules, not by a model, as:</p>
      <ul className="conditions">
        {reading.conditions.map((condition) => (
          <li key={condition}>{condition}</li>
        ))}
      </ul>

      <h3>Disturb the run</h3>
      <label className="small muted" htmlFor="follow-up">
        A second message from the producer, sent at {formatClock(now)}
      </label>
      <div className="inline-form">
        <input id="follow-up" type="text" value={followUp} maxLength={280} onChange={(e) => setFollowUp(e.target.value)} />
        <button type="button" onClick={() => onFollowUp(followUp)} disabled={now < sentAt || followUp.trim() === ''}>
          Send now
        </button>
      </div>
      <button type="button" onClick={onLateReply} disabled={lateReplyDisabled}>
        Deliver an old “queued” reply from 09:01:12
      </button>
      {followUps > 0 && <p className="small muted">{followUps} disturbance(s) added. Reset removes them.</p>}
    </section>
  );
}

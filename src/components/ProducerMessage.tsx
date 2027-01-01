import { useState } from 'react';
import { BRIEF_MESSAGE } from '../data/worlds.ts';
import { formatClock } from '../engine/clock.ts';
import { interpret } from '../engine/interpret.ts';
import { END_AT } from '../engine/simulate.ts';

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
  /** What the agent currently holds the producer to want, follow-ups included. */
  readonly standing: readonly string[];
  readonly followUps: number;
  readonly lateReplyDisabled: boolean;
  readonly onChange: (text: string) => void;
  readonly onFollowUp: (text: string) => void;
  readonly onLateReply: () => void;
}

export function ProducerMessage(props: Props) {
  const { now, sentAt, message, standing, followUps, lateReplyDisabled, onChange, onFollowUp, onLateReply } = props;
  const [followUp, setFollowUp] = useState('Stop, even if we miss the deadline.');
  const arrived = now >= sentAt;
  const conditions = arrived ? standing : interpret(message).conditions;

  return (
    <section className="panel producer" aria-labelledby="producer-title">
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
      <p className="small muted">
        {arrived ? 'Current instruction as understood by the agent' : 'How the agent will interpret the message'}
      </p>
      <ul className="conditions">
        {conditions.map((condition) => (
          <li key={condition}>{condition}</li>
        ))}
      </ul>

      <details>
      <summary>Test a follow-up or delayed reply</summary>
      <div>
      <label className="small muted" htmlFor="follow-up">
        A second message from the producer, arriving at {formatClock(now + 1)}
      </label>
      <form className="inline-form" onSubmit={(event) => {
        event.preventDefault();
        if (now >= sentAt && now < END_AT && followUp.trim()) onFollowUp(followUp);
      }}>
        <input id="follow-up" type="text" value={followUp} maxLength={280} onChange={(e) => setFollowUp(e.target.value)} />
        <button type="submit" disabled={now < sentAt || now >= END_AT || followUp.trim() === ''}>
          Send now
        </button>
      </form>
      <button type="button" onClick={onLateReply} disabled={lateReplyDisabled}>
        Deliver an old “queued” reply from 09:01:12
      </button>
      {(now < sentAt || now >= END_AT) && <p className="small muted">Move the clock between the first producer message and the end of the run to send a follow-up.</p>}
      </div>
      </details>
      {followUps > 0 && <p className="small muted" role="status">Replay changes added: {followUps}. Reset run clears them.</p>}
    </section>
  );
}

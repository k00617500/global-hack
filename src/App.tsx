import { useEffect, useMemo, useState } from 'react';
import { Comparison } from './components/Comparison.tsx';
import { DecisionPanel } from './components/DecisionPanel.tsx';
import { MessageLog } from './components/MessageLog.tsx';
import { Playback } from './components/Playback.tsx';
import { ProducerMessage } from './components/ProducerMessage.tsx';
import { Rules } from './components/Rules.tsx';
import { ScenarioPicker } from './components/ScenarioPicker.tsx';
import { BRIEF_CASES, BRIEF_MESSAGE, INSTRUCTION_AT, STALE_QUEUED_AS_OF, WORLDS } from './data/worlds.ts';
import { describeLog } from './engine/describe.ts';
import { viewOrders } from './engine/orders.ts';
import { decide, recoveryAgent } from './engine/policy.ts';
import { optionsFor } from './engine/score.ts';
import { END_AT, simulate, START_AT, type World } from './engine/simulate.ts';
import { DEFAULT_TIMING, type LogEntry } from './engine/types.ts';
import { usePlayback } from './hooks/usePlayback.ts';

interface FollowUp {
  readonly sentAt: number;
  readonly text: string;
}

const BRIEF_WORLDS = WORLDS.filter((w) => BRIEF_CASES.includes(w.id));

// The scenario lives in the address so a link can point at it. Nothing else is stored.
const worldInAddress = (): World | undefined => WORLDS.find((w) => w.id === window.location.hash.slice(1));

const AGENT_ACTIONS: ReadonlySet<LogEntry['kind']> = new Set(['order_sent', 'cancel_sent', 'question_sent']);

export function App() {
  const [world, setWorld] = useState(() => worldInAddress() ?? WORLDS[0]!);
  const [message, setMessage] = useState(BRIEF_MESSAGE);
  const [followUps, setFollowUps] = useState<readonly FollowUp[]>([]);
  const [lateReplies, setLateReplies] = useState<readonly number[]>([]);
  const { now, running, seek, toggle } = usePlayback(START_AT, END_AT, INSTRUCTION_AT);

  const options = useMemo(
    () => optionsFor([{ sentAt: INSTRUCTION_AT, text: message }, ...followUps]),
    [message, followUps],
  );

  const disturbed = useMemo<World>(
    () => ({
      ...world,
      messages: [
        ...world.messages,
        ...lateReplies.map((at) => ({
          kind: 'shop_status' as const,
          ref: 'R17',
          status: 'queued' as const,
          asOf: STALE_QUEUED_AS_OF,
          at,
        })),
      ],
    }),
    [world, lateReplies],
  );

  useEffect(() => {
    const follow = () => {
      const next = worldInAddress();
      if (next) setWorld(next);
    };
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);

  const run = useMemo(() => simulate(disturbed, recoveryAgent, options), [disturbed, options]);
  const seen = useMemo(() => run.log.filter((e) => e.at <= now), [run, now]);
  // Decide as the agent did: before what it sent in this very second, so the panel can say what it is doing.
  const beforeActing = seen.filter((e) => !(e.at === now && now > START_AT && AGENT_ACTIONS.has(e.kind)));
  const decision = decide(beforeActing, now, DEFAULT_TIMING);
  const eventTimes = useMemo(
    () => [...new Set([...run.log.map((e) => e.at), DEFAULT_TIMING.closeAt])].sort((a, b) => a - b),
    [run],
  );

  const clearDisturbances = () => {
    setFollowUps([]);
    setLateReplies([]);
  };

  const select = (id: string) => {
    const next = WORLDS.find((w) => w.id === id);
    if (!next) return;
    window.history.replaceState(null, '', `#${next.id}`);
    setWorld(next);
    clearDisturbances();
    // Each scenario is shown from the moment the message arrives.
    seek(INSTRUCTION_AT);
  };

  const reset = () => {
    setMessage(BRIEF_MESSAGE);
    clearDisturbances();
    seek(INSTRUCTION_AT);
  };

  return (
    <>
    <a
      className="skip-link"
      href="#main"
      onClick={(event) => {
        // The address after # names the scenario, so move focus without replacing it.
        event.preventDefault();
        document.getElementById('main')?.focus();
      }}
    >
      Skip to content
    </a>
    <main id="main" tabIndex={-1}>
      <header>
        <div>
          <h1>Recovery Agent</h1>
          <p className="muted">
            80 posters, one run, no reply from the print shop. Can it still switch colour without paying twice?
          </p>
        </div>
        <button type="button" onClick={reset}>
          Reset
        </button>
      </header>

      <ScenarioPicker worlds={WORLDS} selected={world} onSelect={select} />

      <Playback
        now={now}
        start={START_AT}
        end={END_AT}
        closeAt={DEFAULT_TIMING.closeAt}
        running={running}
        eventTimes={eventTimes}
        onToggle={toggle}
        onSeek={seek}
      />

      <div className="columns">
        <DecisionPanel decision={decision} orders={viewOrders(seen)} />
        <ProducerMessage
          now={now}
          sentAt={INSTRUCTION_AT}
          message={message}
          standing={decision.mandate.conditions}
          followUps={followUps.length + lateReplies.length}
          lateReplyDisabled={!world.received || now <= STALE_QUEUED_AS_OF}
          onChange={setMessage}
          onFollowUp={(text) => {
            setFollowUps((list) => [...list, { sentAt: now + 1, text }]);
            seek(now + 1);
          }}
          onLateReply={() => {
            setLateReplies((list) => [...list, now + 1]);
            seek(now + 1);
          }}
        />
      </div>

      <MessageLog lines={describeLog(seen)} />
      <Comparison world={disturbed} allWorlds={WORLDS} briefWorlds={BRIEF_WORLDS} options={options} />
      <Rules timing={DEFAULT_TIMING} />

      <footer className="small muted">
        <p>
          A simulation built for HackOrbit 2027. No real orders or payments. The app collects nothing and sends nothing; the
          host may keep ordinary server logs.
        </p>
        <p>
          <a href="https://github.com/k00617500/global-hack" rel="noreferrer">
            Source and documentation
          </a>
        </p>
      </footer>
    </main>
    </>
  );
}

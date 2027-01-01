import { SoundButton } from '../ui/Sound.tsx';
import { useMemo, useState } from 'react';
import { Comparison } from '../components/Comparison.tsx';
import { DecisionPanel } from '../components/DecisionPanel.tsx';
import { MessageLog } from '../components/MessageLog.tsx';
import { Playback } from '../components/Playback.tsx';
import { ProducerMessage } from '../components/ProducerMessage.tsx';
import { Rules } from '../components/Rules.tsx';
import { ScenarioPicker } from '../components/ScenarioPicker.tsx';
import { PrintShop, PrintStaff } from '../components/ShopWorkspaces.tsx';
import { BRIEF_CASES, BRIEF_MESSAGE, INSTRUCTION_AT, STALE_QUEUED_AS_OF, WORLDS } from '../data/worlds.ts';
import { describeLog } from '../engine/describe.ts';
import { viewOrders } from '../engine/orders.ts';
import { decide, recoveryAgent } from '../engine/policy.ts';
import { optionsFor } from '../engine/score.ts';
import { END_AT, simulate, START_AT, type World } from '../engine/simulate.ts';
import { DEFAULT_TIMING, type LogEntry } from '../engine/types.ts';
import { usePlayback } from '../hooks/usePlayback.ts';
import { ResultScreen } from '../ui/ResultScreen.tsx';
import { Segments } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { Brand } from '../ui/Mark.tsx';

interface FollowUp { readonly sentAt: number; readonly text: string }
const BRIEF_WORLDS = WORLDS.filter((world) => BRIEF_CASES.includes(world.id));
const AGENT_ACTIONS: ReadonlySet<LogEntry['kind']> = new Set(['order_sent', 'cancel_sent', 'question_sent']);
const ROLES = [{ value: 'agent', label: 'Agent' }, { value: 'customer', label: 'Producer' }, { value: 'shop', label: 'Shop' }, { value: 'staff', label: 'Staff' }] as const;
const DETAILS = [{ value: 'evidence', label: 'Evidence' }, { value: 'outcomes', label: 'Outcomes' }] as const;

/** The original challenge, replayed second by second with every shop reply the brief describes. */
export function Lab({ hash }: { readonly hash: string }) {
  const [id, setId] = useState(() => hash.slice(1));
  const world = WORLDS.find((w) => w.id === id) ?? WORLDS[0]!;
  const onSelect = (next: string) => { window.history.replaceState(null, '', `#${next}`); setId(next); };
  const [role, setRole] = useState<(typeof ROLES)[number]['value']>('agent');
  const [detail, setDetail] = useState<(typeof DETAILS)[number]['value']>('evidence');
  const [message, onChange] = useState(BRIEF_MESSAGE);
  const [followUps, setFollowUps] = useState<readonly FollowUp[]>([]);
  const [lateReplies, setLateReplies] = useState<readonly number[]>([]);
  const [assignments, setAssignments] = useState<Readonly<Record<string, string>>>({});
  const { now, running, seek, toggle } = usePlayback(START_AT, END_AT, INSTRUCTION_AT);

  const options = useMemo(
    () => optionsFor([{ sentAt: INSTRUCTION_AT, text: message }, ...followUps]),
    [message, followUps],
  );
  const disturbed = useMemo<World>(() => ({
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
  }), [world, lateReplies]);

  const run = useMemo(() => simulate(disturbed, recoveryAgent, options), [disturbed, options]);
  const seen = useMemo(() => run.log.filter((entry) => entry.at <= now), [run, now]);
  const log = useMemo(() => describeLog(seen), [seen]);
  const beforeActing = seen.filter((entry) => !(entry.at === now && now > START_AT && AGENT_ACTIONS.has(entry.kind)));
  const decision = decide(beforeActing, now, DEFAULT_TIMING);
  const eventTimes = useMemo(
    () => [...new Set([...run.log.map((entry) => entry.at), DEFAULT_TIMING.closeAt])].sort((a, b) => a - b),
    [run],
  );

  const printed = run.pressJobs.filter((j) => j.cancelledAt === null && j.pressStartsAt <= END_AT);
  const inks = printed.map((j) => j.colour).join(' and ');
  // Green when what the producer last clearly asked for is what came out.
  const wish = decision.mandate.clear;
  const outcome = {
    good: wish === 'stop' ? printed.length === 0 : printed.length === 1 && printed[0]!.colour === (wish === 'switch' ? 'navy' : 'red'),
    title: printed.length === 0 ? 'Nothing printed.' : printed.length > 1 ? 'Printed twice.' : `Printed once, in ${inks}.`,
    reason: decision.headline,
    figures: [[String(printed.length), 'batches printed'], [String(Math.max(0, printed.length - 1)), 'duplicates']] as const,
  };

  const rewind = () => {
    setFollowUps([]);
    setLateReplies([]);
    setAssignments({});
    seek(INSTRUCTION_AT);
  };

  return (
    <div className="lab">
      <nav className="site-nav" aria-label="Main"><div><Brand /><div className="row"><SoundButton /><a className="button primary" href="#demo">Try the shop</a></div></div></nav>
      <main id="main" tabIndex={-1}>
        <header className="page-head"><div><h1>Order R17, second by second</h1><p className="muted">80 red posters were sent. The reply never came. Then the producer changed their mind.</p></div>
          <button type="button" onClick={() => { onChange(BRIEF_MESSAGE); rewind(); }}><Icon name="reset" /> Reset</button></header>
        <div className="run-grid">
          <ScenarioPicker worlds={WORLDS} selected={world} onSelect={(next) => { rewind(); onSelect(next); }} />
          <Playback now={now} start={START_AT} end={END_AT} closeAt={DEFAULT_TIMING.closeAt} running={running} eventTimes={eventTimes} onToggle={toggle} onSeek={seek} />
        </div>
        <ResultScreen show={now >= END_AT && !running} outcome={outcome} onAgain={toggle} />
        <div className="workbench">
          <div className="stack"><Segments label="Point of view" value={role} options={ROLES} onChange={setRole} />
            {role === 'agent' && <DecisionPanel decision={decision} orders={viewOrders(seen)} />}
            {role === 'customer' && <ProducerMessage
          now={now}
          sentAt={INSTRUCTION_AT}
          message={message}
          standing={decision.mandate.conditions}
          followUps={followUps.length + lateReplies.length}
          lateReplyDisabled={!world.received || now <= STALE_QUEUED_AS_OF || now >= END_AT || lateReplies.includes(now + 1)}
          onChange={onChange}
          onFollowUp={(text) => {
            setFollowUps((list) => [...list, { sentAt: now + 1, text }]);
            seek(now + 1);
          }}
          onLateReply={() => {
            setLateReplies((list) => [...list, now + 1]);
            seek(now + 1);
          }}
        />}
            {role === 'shop' && <PrintShop jobs={run.pressJobs} seen={seen} now={now} />}
            {role === 'staff' && <PrintStaff jobs={run.pressJobs} now={now} assignments={assignments}
            onAssign={(ref, name) => setAssignments((previous) => ({ ...previous, [ref]: name }))} />}
          </div>
          <div className="stack"><Segments label="Details" value={detail} options={DETAILS} onChange={setDetail} />
            {detail === 'evidence' ? <MessageLog lines={log} /> : <Comparison world={disturbed} allWorlds={WORLDS} briefWorlds={BRIEF_WORLDS} options={options} />}
          </div>
        </div>
        <Rules timing={DEFAULT_TIMING} />
      </main>
    </div>
  );
}

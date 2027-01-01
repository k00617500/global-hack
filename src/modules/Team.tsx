import { useFilter } from '../ui/Filter.tsx';
import { useState } from 'react';
import { removePin } from '../shop/pins.ts';
import { addOperator, assign, clockIn, clockOut, removeOperator, saveDuty, useNow } from '../shop/store.ts';
import { DAYS, dutyOf, hoursThisWeek, jobsOf, operators, PRESENCE, presence, proposals } from '../shop/team.ts';
import type { Person } from '../shop/types.ts';
import { once, Select, TextField, Toggle } from '../ui/fields.tsx';
import { Icon } from '../ui/Icon.tsx';
import { Kpi, Kpis } from '../ui/charts.tsx';
import { useDesk } from './nav.tsx';
import { Face } from './Shell.tsx';

const HOURS = Array.from({ length: 25 }, (_, h) => ({ value: String(h), label: `${String(h % 24).padStart(2, '0')}:00` }));

function Member({ person }: { readonly person: Person }) {
  const { db, me, go } = useDesk();
  const now = useNow();
  const [removing, setRemoving] = useState(false);
  const [failed, setFailed] = useState('');
  const duty = dutyOf(db, person.id);
  const state = presence(duty, now);
  const jobs = jobsOf(db, person.id);
  const boss = me.role === 'shop';
  const own = me.id === person.id;
  const remove = async () => { try { if (!removeOperator(person.id)) throw new Error('That was not saved.'); await removePin(person.id); } catch (e) { setFailed(e instanceof Error ? e.message : 'That did not work.'); } };
  return (
    <section className="panel member" data-in>
      <header><Face person={person} size={44} /><div><h2>{person.name}</h2><small data-state={state}>{person.code ? `${person.code}, ` : ''}{PRESENCE[state]}</small></div>
        {(boss || own) && state !== 'leave' && <button type="button" className={state === 'in' ? undefined : 'primary'} onClick={once(() => (state === 'in' ? clockOut(person.id) : clockIn(person.id)))}>{state === 'in' ? 'Clock out' : 'Clock in'}</button>}</header>
      <p className="muted small">{hoursThisWeek(duty, now).toFixed(1)} h this week. Shift {HOURS[duty.from]!.label} to {HOURS[duty.to]!.label}, {duty.days.map((d) => DAYS[d]).join(', ') || 'no days'}.</p>
      {jobs.length ? <ul className="chips" role="list">{jobs.map((o) => <li key={o.id}><button type="button" onClick={() => go('order', o.id)}>{o.label}</button></li>)}</ul> : <p className="muted small">No jobs assigned.</p>}
      {boss && <details><summary>Shift and leave</summary>
        <div className="stack">
          <div className="days" role="group" aria-label={`Working days of ${person.name}`}>{DAYS.map((name, d) => <button key={name} type="button" aria-pressed={duty.days.includes(d)} onClick={() => saveDuty(person.id, { days: duty.days.includes(d) ? duty.days.filter((x) => x !== d) : [...duty.days, d].sort() })}>{name}</button>)}</div>
          <div className="hours"><Select label="Starts" value={String(duty.from)} options={HOURS.slice(0, duty.to)} onChange={(v) => saveDuty(person.id, { from: Number(v) })} /><Select label="Ends" value={String(duty.to)} options={HOURS.slice(duty.from + 1)} onChange={(v) => saveDuty(person.id, { to: Number(v) })} /></div>
          <Toggle label="On leave" note="No jobs are suggested until this is off." on={!!duty.leave} onChange={(leave) => saveDuty(person.id, { leave })} />
          {!person.demo && <div><button type="button" className="quiet" onClick={() => (removing ? void remove() : setRemoving(true))}><Icon name="trash" /> {removing ? `Press again to remove ${person.name}` : 'Remove'}</button>{failed && <p className="error" role="alert">{failed}</p>}</div>}
        </div>
      </details>}
    </section>
  );
}

export function Team() {
  const { db, me } = useDesk();
  const now = useNow();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [later, setLater] = useState(false);
  const boss = me.role === 'shop';
  const team = operators(db);
  const offered = proposals(db, now);
  const unnamed = db.orders.filter((o) => ['live', 'queued', 'printing'].includes(o.stage) && !team.some((p) => p.id === o.staff)).length;
  const count = (state: string) => team.filter((p) => presence(dutyOf(db, p.id), now) === state).length;
  const add = () => {
    try { addOperator(name, code); setName(''); setCode(''); setError(''); } catch (e) { setError(e instanceof Error ? e.message : 'That did not work.'); }
  };
  // An operator sees their own card first.
  const { show, bar, matches } = useFilter(me.id, 'team', [['all', 'All'], ['in', 'Clocked in'], ['leave', 'On leave']] as const);
  const sorted = boss ? team : [...team].sort((a, b) => Number(b.id === me.id) - Number(a.id === me.id));
  const shown = sorted.filter((p) => (show === 'all' || presence(dutyOf(db, p.id), now) === show) && matches(`${p.name} ${p.code ?? ''}`));
  return (
    <>
      <header className="page-head" data-in><h1>Press team</h1></header>
      <Kpis>
        <Kpi name="Clocked in" value={String(count('in'))} note={`of ${team.length} operators`} />
        <Kpi name="Due, not in" value={String(count('due'))} note="their shift is running" tone={count('due') ? 'bad' : undefined} />
        <Kpi name="On leave" value={String(count('leave'))} note="not offered jobs" />
        <Kpi name="Jobs without an operator" value={String(unnamed)} note="waiting for a name" />
      </Kpis>
      <div className="stack">
        {boss && !later && offered.length > 0 && <section className="panel stack" data-in aria-label="Suggested assignments"><h3>Klərvoians suggests</h3>
          <ul className="verdicts" role="list">{offered.map(({ order, person }) => <li key={order.id}><Icon name="press" /><div><b>{order.label} to {person.name}</b><small>Least to do among those here now.</small></div><button type="button" onClick={once(() => assign(order.id, person.id, person.name))}>Approve</button></li>)}</ul>
          <div className="row"><button type="button" className="primary" onClick={once(() => offered.forEach(({ order, person }) => assign(order.id, person.id, person.name)))}>Approve all</button><button type="button" className="quiet" onClick={() => setLater(true)}>Not now</button></div></section>}
        {boss && unnamed > 0 && !offered.length && <p className="muted" data-in>Nobody is clocked in or due. Clock someone in and Klərvoians suggests who takes what.</p>}
        {bar}
        {!shown.length && <p className="muted">Nobody matches.</p>}
        <div className="grid">{shown.map((p) => <div key={p.id} data-span="6"><Member person={p} /></div>)}</div>
        {boss && <form className="panel stack" data-in onSubmit={(e) => { e.preventDefault(); add(); }}><h3>Add an operator</h3><TextField label="Name" value={name} max={32} onChange={setName} /><TextField label="Staff ID (made for you if left empty)" value={code} max={12} onChange={setCode} />{error && <p className="error" role="alert">{error}</p>}<p className="muted small">Each operator has their own staff ID, so two people with the same name stay apart. They sign in with the starter PIN 0000 and then choose their own.</p><div><button className="primary" disabled={!name.trim()}>Add</button></div></form>}
      </div>
    </>
  );
}

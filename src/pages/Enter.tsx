import { useEffect, useRef, useState } from 'react';
import { Face } from '../modules/Shell.tsx';
import { modulesFor, ROLE_NAMES, TITLES } from '../modules/nav.tsx';
import { checkPin, DEFAULT_PIN, DEMO_PINS, demoOf, removePin, setPin } from '../shop/pins.ts';
import { restoreProfile } from '../shop/restore.ts';
import { addPerson, removePerson, useDb } from '../shop/store.ts';
import type { Contact, Person, Prefs, Role } from '../shop/types.ts';
import { ContactFields } from '../ui/ContactFields.tsx';
import { PinPad, TextField } from '../ui/fields.tsx';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { Brand, Mark } from '../ui/Mark.tsx';
import { useEnter } from '../ui/motion.ts';
import { askForTour } from '../ui/Tour.tsx';

interface Choice<T extends string> { readonly value: T; readonly title: string; readonly note: string; readonly icon: IconName }
const ROLES: readonly Choice<Role>[] = [
  { value: 'customer', title: 'I order prints', note: 'Order, track, change', icon: 'user' },
  { value: 'shop', title: 'I run the shop', note: 'Sales, stock, till, schedule', icon: 'chart' },
  { value: 'staff', title: 'I work the press', note: 'Queue, plan, report what happened', icon: 'press' },
];
const FOCUS: Readonly<Record<Role, readonly Choice<string>[]>> = {
  customer: [{ value: 'track', title: 'Knowing where my order is', note: 'Today opens on your live job', icon: 'clock' }, { value: 'talk', title: 'Talking to a person', note: 'Messages moves to the top', icon: 'chat' }],
  shop: [{ value: 'money', title: 'Sales', note: 'Today opens on revenue and forecast', icon: 'chart' }, { value: 'counter', title: 'The counter', note: 'Till moves to the top', icon: 'till' }, { value: 'stock', title: 'Running out of things', note: 'Stock moves to the top', icon: 'stock' }],
  staff: [{ value: 'press', title: 'The job in front of me', note: 'Today opens on the press', icon: 'press' }, { value: 'plan', title: 'The whole day', note: 'Press plan moves to the top', icon: 'plan' }, { value: 'stock', title: 'Materials', note: 'Stock moves to the top', icon: 'stock' }],
};
const PACE: readonly Choice<Prefs['pace']>[] = [{ value: 'ask', title: 'Ask me first', note: 'A replacement waits for your yes', icon: 'chat' }, { value: 'act', title: 'Just handle it', note: 'Klərvoians replaces a dead order by itself', icon: 'spark' }];
const AI: readonly Choice<'yes' | 'no'>[] = [{ value: 'yes', title: 'Use AI too', note: 'Sends questions and job titles to Google or Mistral, not people’s names', icon: 'spark' }, { value: 'no', title: 'This device only', note: 'Exact lookups, nothing leaves', icon: 'lock' }];
const ABOUT: Readonly<Record<string, string>> = { 'demo-mara': 'Orders prints and changes their mind', 'demo-oskar': 'Orders prints, cares about artwork', 'demo-ines': 'Owns the shop', 'demo-theo': 'Works the press', 'demo-juno': 'Works the press' };
const message = (e: unknown) => (e instanceof Error ? e.message : 'That did not work. Try again.');

function Top({ bar, children }: { readonly bar?: boolean; readonly children: React.ReactNode }) {
  return <nav className="gate-top" aria-label="Main"><div data-bar={bar || undefined}>{children}</div></nav>;
}
/** Moves focus to the new question, because the button that was pressed is gone. */
function useFollow(step: unknown) {
  const ref = useEnter<HTMLDivElement>(step);
  const first = useRef(step);
  useEffect(() => {
    if (first.current === step) return;
    first.current = step;
    const title = ref.current?.querySelector('h1');
    if (!title || ref.current!.contains(document.activeElement)) return;
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }, [step, ref]);
  return ref;
}
function Pick({ icon, face, title, note, main = false, onClick }: { readonly icon?: IconName; readonly face?: Person; readonly title: string; readonly note: string; readonly main?: boolean; readonly onClick: () => void }) {
  return <button type="button" className="pick" data-main={main || undefined} data-in onClick={onClick}>{face ? <Face person={face} size={52} /> : <span className="pick-icon"><Icon name={icon!} size={22} /></span>}<span><b>{title}</b><small>{note}</small></span><Icon name="arrow" /></button>;
}

/** The one question between the landing page and the app: new here, or coming back? */
export function Enter({ onDone }: { readonly onDone: (id: string) => void }) {
  const { people } = useDb();
  const [who, setWho] = useState<Person | null>(null);
  const [step, setStep] = useState<'start' | 'restore' | 'pin' | 'starter' | 'choose' | 'confirm'>('start');
  const [draft, setDraft] = useState('');
  const [lost, setLost] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ref = useFollow(step);
  const own = people.filter((p) => !p.demo);
  const to = (next: typeof step, why = '') => { setStep(next); setError(why); setLost(false); };
  const run = async (work: () => Promise<void>) => { setBusy(true); setError(''); try { await work(); } catch (e) { setError(message(e)); } finally { setBusy(false); } };
  const back = () => { if (step === 'start') location.hash = ''; else { setWho(null); to('start'); } };
  const submit = (pin: string) => void run(async () => {
    const person = who!;
    if (step === 'confirm') {
      if (pin !== draft) { to('choose', 'Those two were different. Choose again.'); return; }
      await setPin(person.id, pin);
      onDone(person.id);
    } else if (step === 'choose') {
      if (pin === DEFAULT_PIN) throw new Error('Pick something other than 0000.');
      setDraft(pin);
      to('confirm');
    } else {
      const demo = demoOf(pin);
      // A demo PIN works on anyone's lock screen, and only ever opens that demo account.
      if (demo && demo !== person.id) { onDone(demo); return; }
      if (await checkPin(person.id, pin) && !person.demo) to('choose'); else onDone(person.id);
    }
  });
  const restore = (file: File | undefined) => { if (file) void run(async () => { const { person } = await restoreProfile(file); setWho(person); to('starter'); }); };
  const forget = () => void run(async () => { await removePin(who!.id); removePerson(who!.id); setWho(null); to('start'); });
  const name = who?.name.split(' ')[0];
  return (
    <div className="gate-page"><Top><Brand /><button type="button" className="quiet" onClick={back}><Icon name="back" /> Back</button></Top>
      <main id="main" tabIndex={-1} ref={ref} key={step} className="gate-main" data-pin={who ? true : undefined}>
        {!who && step === 'start' && <>
          <div data-in><h1>{own.length ? 'Good to see you' : 'Have we met?'}</h1><p className="muted">{own.length ? 'Your profile is on this device, right where you left it.' : 'No email and no password. Just a PIN for this device.'}</p></div>
          <div className="picks">
            {own.map((p, i) => <Pick key={p.id} face={p} main={!i} title={`Continue as ${p.name}`} note={`${ROLE_NAMES[p.role]}. Enter your PIN`} onClick={() => { setWho(p); to('pin'); }} />)}
            <Pick icon="star" main={!own.length} title="I am new here" note="Choose a PIN and set up your profile" onClick={() => { location.hash = '#new'; }} />
            <Pick icon="login" title="I already have a profile" note="Bring it back from another device" onClick={() => to('restore')} />
          </div>
          <div data-in><h2>Demo accounts</h2><p className="muted small">Invented people who share one shop. Tap one, or type its PIN on a lock screen.</p></div>
          <ul className="demo-list" role="list">{people.filter((p) => p.demo).map((p) => <li key={p.id} data-in><button type="button" onClick={() => onDone(p.id)}><Face person={p} size={40} /><span><b>{p.name}</b><small>{ABOUT[p.id]}</small></span><kbd>{DEMO_PINS[p.id]}</kbd></button></li>)}</ul></>}
        {!who && step === 'restore' && <>
          <div data-in><h1>Bring your profile back</h1><p className="muted">Your profile lives on your own device, not on a server. Choose the copy you downloaded from Settings on the other one. Your name, choices and pictures come back. Orders stay with the shop that took them.</p></div>
          <label className="drop" data-in onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); restore(e.dataTransfer.files[0]); }}><Icon name="file" size={26} /><b>Choose my copy</b><small>latch-data.json</small><input type="file" accept="application/json,.json" disabled={busy} onChange={(e) => { restore(e.target.files?.[0]); e.target.value = ''; }} /></label>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="button" onClick={() => { location.hash = '#new'; }}>I have no copy. Start fresh</button></>}
        {who && <div className="pin-step">
          {step === 'pin' && <div data-in><Face person={who} size={84} /></div>}
          <div data-in><h1>{step === 'pin' ? `Welcome back, ${name}` : step === 'starter' ? `Your starter PIN is ${DEFAULT_PIN}` : step === 'choose' ? 'Choose your own PIN' : 'Type it once more'}</h1>
            <p className="muted">{step === 'pin' ? (who.demo ? `The demo PIN is ${DEMO_PINS[who.id]}.` : 'Type your four digits.') : step === 'starter' ? `Type ${DEFAULT_PIN}. You choose your own next.` : 'Four digits you will remember.'}</p></div>
          <PinPad label="PIN" busy={busy} error={error} onDone={submit} />
          {step === 'pin' && !who.demo && (lost
            ? <div className="lost-pin" role="alert"><p>Nobody can recover a PIN, because it never leaves this device. Starting over removes this profile and its pictures. Orders stay in the shop’s books.</p><div className="row"><button type="button" onClick={() => setLost(false)}>Keep trying</button><button type="button" className="danger" disabled={busy} onClick={forget}>Delete and start over</button></div></div>
            : <button type="button" className="quiet" onClick={() => setLost(true)}>I forgot my PIN</button>)}
        </div>}
      </main></div>
  );
}

const WELCOME = [
  ['Changed your mind? Say so.', 'Write it the way you would say it. Klərvoians finds the order you mean and works out what you want changed.'],
  ['A silent press is not a yes.', 'When the press stops answering, other systems send the job again and print it twice. Klərvoians waits for proof that the first one is dead.'],
  ['One print comes out.', 'If a change is safe, it is made. If anything is unclear, the job pauses and you get a question.'],
] as const;
const STEPS = 12;
function Scene({ at }: { readonly at: number }) {
  return <div className="scene" data-in aria-hidden="true">
    {at === 0 && <><p data-mine>Can you print it in navy instead?</p><p><Mark size={16} /> Navy it is. Checking the press first.</p></>}
    {at === 1 && <><div><b>Sent to the press</b><small>0:00</small></div><div data-wait><b>No answer</b><small>0:30</small></div><div><b>Blind retry would print twice</b><Icon name="close" /></div><div data-good><b>Klərvoians waits for proof</b><Icon name="check" /></div></>}
    {at === 2 && <div className="scene-total"><strong>1</strong><span>job printed</span><strong>0</strong><span>printed twice</span></div>}
  </div>;
}
function Choices<T extends string>({ name, options, value, onPick }: { readonly name: string; readonly options: readonly Choice<T>[]; readonly value: T | ''; readonly onPick: (v: T) => void }) {
  return <fieldset className="picks"><legend className="sr-only">{name}</legend>{options.map((o) => <label key={o.value} className="pick" data-in><input type="radio" name={name} checked={value === o.value} onChange={() => onPick(o.value)} /><span className="pick-icon"><Icon name={o.icon} size={22} /></span><span><b>{o.title}</b><small>{o.note}</small></span><i className="tick"><Icon name="check" size={14} /></i></label>)}</fieldset>;
}
/** Each answer changes something real: the module order, how replacements are handled, and where questions go. */
export function Onboard({ onDone }: { readonly onDone: (id: string) => void }) {
  const [step, setStep] = useState(0);
  const [role, setRole] = useState<Role | ''>('');
  const [focus, setFocus] = useState('');
  const [pace, setPace] = useState<Prefs['pace']>('ask');
  const [ai, setAi] = useState(false);
  const [name, setName] = useState('');
  const [made, setMade] = useState<Person | null>(null);
  const [draft, setDraft] = useState('');
  const [contact, setContact] = useState<Contact>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ref = useFollow(step);
  const to = (n: number, why = '') => { setStep(n); setError(why); };
  const next = () => to(step + 1);
  const pin = async (typed: string) => {
    setBusy(true);
    setError('');
    try {
      if (step === 8) { if (typed !== DEFAULT_PIN) throw new Error(`The starter PIN is ${DEFAULT_PIN}.`); to(9); }
      else if (step === 9) { if (typed === DEFAULT_PIN) throw new Error('Pick something other than 0000.'); if (demoOf(typed)) throw new Error('That PIN opens a demo account. Choose another.'); setDraft(typed); to(10); }
      else if (typed !== draft) to(9, 'Those two were different. Choose again.');
      else {
        // The profile is made here, so leaving half way leaves nothing behind.
        const person = made ?? addPerson({ name, role: role || 'customer', contact, prefs: { focus, pace, ai } });
        setMade(person);
        try { await setPin(person.id, typed); } catch (e) { to(9, message(e)); return; }
        to(11);
      }
    } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };
  const taken = useDb().people.some((p) => p.id !== made?.id && p.name.toLowerCase() === name.trim().toLowerCase());
  const blocked = (step === 3 && !role) || (step === 4 && (!name.trim() || taken));
  const pinning = step >= 8 && step <= 10;
  const last = step === STEPS - 1;
  const finish = (tour: boolean) => { if (tour) askForTour(); onDone(made!.id); };
  return (
    <div className="gate-page"><Top bar><span className="gate-brand"><Brand /></span><div className="progress" role="progressbar" aria-label="Setup progress" aria-valuemin={1} aria-valuemax={STEPS} aria-valuenow={step + 1}><i style={{ width: `${((step + 1) / STEPS) * 100}%` }} /></div><small>{step + 1} of {STEPS}</small>{step < 3 ? <button type="button" className="quiet" onClick={() => to(3)}>Skip</button> : !last && <button type="button" className="quiet" onClick={() => { location.hash = '#enter'; }}>Leave</button>}</Top>
      <main id="main" tabIndex={-1} className="gate-main gate-steps">
        <form ref={ref as unknown as React.Ref<HTMLFormElement>} key={step} onSubmit={(e) => { e.preventDefault(); if (!blocked && !pinning && !last) next(); }}>
          <div className="gate-body" data-intro={step < 3 || undefined}>
            {step < 3 && <><Scene at={step} /><div data-in><h1>{WELCOME[step]![0]}</h1><p>{WELCOME[step]![1]}</p></div></>}
            {step === 3 && <><div data-in><h1>What do you do here?</h1><p className="muted">It decides which modules you get.</p></div><Choices name="Role" options={ROLES} value={role} onPick={(r) => { setRole(r); setFocus(''); }} /></>}
            {step === 4 && <><div data-in><h1>What should we call you?</h1><p className="muted">The shop sees this next to your orders. The rest is optional. Anyone who opens the shop on this device can see it; only your language is sent to the AI, so it can answer in it.</p></div><div data-in><TextField label="Name" value={name} onChange={setName} max={32} autoFocus />{taken && <p className="error" role="alert">That name is taken on this device.</p>}</div>{name.trim() && <div className="who-now"><Face person={{ name, tint: 0 }} size={52} /><span><b>{name.trim()}</b><small>{role && ROLE_NAMES[role]}</small></span></div>}<div data-in><ContactFields value={contact} onChange={setContact} /></div></>}
            {step === 5 && <><div data-in><h1>What matters most?</h1><p className="muted">It decides what sits next to Today in your dock.</p></div><Choices name="Focus" options={FOCUS[role || 'customer']} value={focus} onPick={setFocus} /></>}
            {step === 6 && <><div data-in><h1>If the press cannot print it, what then?</h1><p className="muted">Klərvoians never sends a second order before the first is confirmed dead.</p></div><Choices name="Replacement" options={PACE} value={pace} onPick={setPace} /></>}
            {step === 7 && <><div data-in><h1>Who may answer your questions?</h1><p className="muted">You can change this later in Settings.</p></div><Choices name="Answers" options={AI} value={ai ? 'yes' : 'no'} onPick={(a) => setAi(a === 'yes')} /></>}
            {pinning && <div className="pin-step"><div data-in><h1>{step === 8 ? `Your starter PIN is ${DEFAULT_PIN}` : step === 9 ? 'Choose your own PIN' : 'Type it once more'}</h1><p className="muted">{step === 8 ? `Type ${DEFAULT_PIN}. You choose your own next.` : 'Four digits you will remember.'}</p></div><PinPad label={['Starter PIN', 'New PIN', 'New PIN again'][step - 8]!} busy={busy} error={error} onDone={(p) => void pin(p)} /></div>}
            {last && made && <><div data-in><h1>You are in, {made.name.split(' ')[0]}</h1><p className="muted">This is what your answers set up.</p></div><section className="summary" data-in><div><b>Your dock</b><ul role="list">{modulesFor(made).map((v) => <li key={v}><Icon name={TITLES[v][1]} size={16} /> {TITLES[v][0]}</li>)}</ul></div><p><Icon name="check" size={16} /> {pace === 'ask' ? 'Klərvoians asks you before a replacement.' : 'Klərvoians replaces a dead order by itself.'}</p><p><Icon name="check" size={16} /> {ai ? 'Open questions may go to Mistral.' : 'Answers come from this device only.'}</p></section></>}
          </div>
          <footer className="gate-foot">{last ? <><button type="button" onClick={() => finish(true)}>Show me around</button><button type="button" className="primary" onClick={() => finish(false)}>Start exploring</button></>
            : <><button type="button" className="quiet" disabled={!step || busy} onClick={() => to(step - 1)}><Icon name="back" /> Back</button><div className="row">{step >= 5 && step <= 7 && <button type="button" className="quiet" onClick={next}>Skip</button>}{!pinning && <button className="primary" disabled={blocked}>{step < 3 ? 'Next' : 'Continue'} <Icon name="arrow" /></button>}</div></>}</footer>
        </form>
      </main></div>
  );
}

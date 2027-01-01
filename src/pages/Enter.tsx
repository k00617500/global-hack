import { useEffect, useRef, useState } from 'react';
import { Face } from '../modules/Shell.tsx';
import { checkPin, DEFAULT_PIN, setPin } from '../shop/pins.ts';
import { addPerson, useDb } from '../shop/store.ts';
import type { Person, Prefs, Role } from '../shop/types.ts';
import { PinPad, TextField } from '../ui/fields.tsx';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { InkField } from '../ui/InkField.tsx';
import { Brand, Mark } from '../ui/Mark.tsx';
import { useEnter } from '../ui/motion.ts';

interface Choice<T extends string> { readonly value: T; readonly title: string; readonly note: string; readonly icon: IconName }
const ROLES: readonly Choice<Role>[] = [
  { value: 'customer', title: 'I order prints', note: 'Design, order, track, change', icon: 'poster' },
  { value: 'shop', title: 'I run the shop', note: 'Sales, stock, till, schedule', icon: 'chart' },
  { value: 'staff', title: 'I work the press', note: 'Queue, plan, report what happened', icon: 'press' },
];
const FOCUS: Readonly<Record<Role, readonly Choice<string>[]>> = {
  customer: [{ value: 'track', title: 'Knowing where my order is', note: 'Today opens on your live job', icon: 'clock' }, { value: 'design', title: 'Getting my artwork right', note: 'Designs moves to the top', icon: 'art' }, { value: 'talk', title: 'Talking to a person', note: 'Messages moves to the top', icon: 'chat' }],
  shop: [{ value: 'money', title: 'Sales', note: 'Today opens on revenue and forecast', icon: 'chart' }, { value: 'counter', title: 'The counter', note: 'Till moves to the top', icon: 'till' }, { value: 'stock', title: 'Running out of things', note: 'Stock moves to the top', icon: 'stock' }],
  staff: [{ value: 'press', title: 'The job in front of me', note: 'Today opens on the press', icon: 'press' }, { value: 'plan', title: 'The whole day', note: 'Press plan moves to the top', icon: 'plan' }, { value: 'stock', title: 'Materials', note: 'Stock moves to the top', icon: 'stock' }],
};
const PACE: readonly Choice<Prefs['pace']>[] = [{ value: 'ask', title: 'Ask me first', note: 'A replacement waits for your yes', icon: 'chat' }, { value: 'act', title: 'Just handle it', note: 'Latch replaces a dead order by itself', icon: 'spark' }];
const AI: readonly Choice<'yes' | 'no'>[] = [{ value: 'yes', title: 'Use Mistral too', note: 'Sends questions, order facts and job titles, not people’s names', icon: 'spark' }, { value: 'no', title: 'This device only', note: 'Exact lookups, nothing leaves', icon: 'lock' }];
const PINKS = ['Coral', 'Violet', 'Sky', 'Lime', 'Rose', 'Teal'];

function Choices<T extends string>({ options, onPick }: { readonly options: readonly Choice<T>[]; readonly onPick: (v: T) => void }) {
  return <div className="choices">{options.map((o) => <button key={o.value} type="button" data-in onClick={() => onPick(o.value)}><Icon name={o.icon} size={26} /><span><b>{o.title}</b><small>{o.note}</small></span><Icon name="arrow" /></button>)}</div>;
}
function Frame({ ink, step, steps, children }: { readonly ink: string; readonly step: unknown; readonly steps?: readonly [number, number]; readonly children: React.ReactNode }) {
  const ref = useEnter<HTMLDivElement>(step);
  const first = useRef(step);
  useEffect(() => {
    if (first.current === step) return;
    first.current = step;
    // The button that was pressed is gone. Carry on from the new question unless a field already took over.
    const el = ref.current;
    const title = el?.querySelector('h1');
    if (!el || !title || el.contains(document.activeElement)) return;
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }, [step, ref]);
  return (
    <div className="enter"><div className="enter-art"><InkField ink={ink} mode="flute" /><Mark size={132} state="intro" flat /></div>
      <main id="main" tabIndex={-1} className="enter-main"><nav aria-label="Main"><Brand />{steps && <span className="steps" role="img" aria-label={`Step ${steps[0]} of ${steps[1]}`}>{Array.from({ length: steps[1] }, (_, i) => <i key={i} data-on={i < steps[0] || undefined} />)}</span>}</nav><div ref={ref} key={String(step)} className="enter-step">{children}</div></main></div>
  );
}
const message = (e: unknown) => (e instanceof Error ? e.message : 'That did not work. Try again.');

/** Choose a face, then four digits. */
export function Enter({ onDone }: { readonly onDone: (id: string) => void }) {
  const { people } = useDb();
  const [who, setWho] = useState<Person | null>(null);
  const [fresh, setFresh] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (work: () => Promise<void>) => { setBusy(true); setError(''); try { await work(); } catch (e) { setError(message(e)); } finally { setBusy(false); } };
  const back = () => { setWho(null); setFresh(false); setError(''); };
  const step = fresh ? 'fresh' : who?.id ?? 'people';
  return (
    <Frame ink={who ? PINKS[who.tint % PINKS.length]! : 'Teal'} step={step}>
      {!who ? <><h1 data-in>Who’s here?</h1>
        <ul className="faces" role="list">{people.map((p) => <li key={p.id} data-in><button type="button" onClick={() => setWho(p)}><Face person={p} size={64} /><b>{p.name}</b><small>{{ customer: 'Customer', shop: 'Shop', staff: 'Press' }[p.role]}{p.demo ? ' · demo' : ''}</small></button></li>)}
          <li data-in><a href="#new"><span className="face add"><Icon name="plus" size={26} /></span><b>New profile</b><small>About a minute</small></a></li></ul></>
        : fresh ? <><h1 data-in>Pick your own PIN</h1><p className="muted" data-in>Four digits nobody else here uses.</p><div data-in><PinPad label="New PIN" busy={busy} error={error} onDone={(pin) => void run(async () => { await setPin(who.id, pin); onDone(who.id); })} /></div></>
          : <><button type="button" className="quiet back" onClick={back}><Icon name="back" /> Someone else</button><div className="who" data-in><Face person={who} size={64} /><h1>Hi, {who.name.split(' ')[0]}</h1></div><div data-in><PinPad label="PIN" busy={busy} error={error} onDone={(pin) => void run(async () => { if (await checkPin(who.id, pin) && !who.demo) setFresh(true); else onDone(who.id); })} /></div><p className="muted small">New and demo profiles start with {DEFAULT_PIN}.</p></>}
    </Frame>
  );
}
/** Each answer changes something real: the module order, how replacements are handled, and where questions go. */
export function Onboard({ onDone }: { readonly onDone: (id: string) => void }) {
  const [step, setStep] = useState(0);
  const [role, setRole] = useState<Role>('customer');
  const [focus, setFocus] = useState('');
  const [pace, setPace] = useState<Prefs['pace']>('ask');
  const [ai, setAi] = useState(true);
  const [name, setName] = useState('');
  const [made, setMade] = useState<Person | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const next = () => setStep((s) => s + 1);
  const create = () => { try { setMade(addPerson({ name, role, prefs: { focus, pace, ai } })); setError(''); next(); } catch (e) { setError(message(e)); } };
  const save = async (pin: string) => { setBusy(true); setError(''); try { await setPin(made!.id, pin); onDone(made!.id); } catch (e) { setError(message(e)); } finally { setBusy(false); } };
  return (
    <Frame ink={PINKS[step]!} step={step} steps={[step + 1, 6]}>
      {step > 0 && step < 5 && <button type="button" className="quiet back" onClick={() => setStep(step - 1)}><Icon name="back" /> Back</button>}
      {step === 0 && <><h1 data-in>What brings you in?</h1><Choices options={ROLES} onPick={(r) => { setRole(r); next(); }} /></>}
      {step === 1 && <><h1 data-in>What matters most?</h1><Choices options={FOCUS[role]} onPick={(f) => { setFocus(f); next(); }} /></>}
      {step === 2 && <><h1 data-in>If an order dies, what then?</h1><Choices options={PACE} onPick={(p) => { setPace(p); next(); }} /></>}
      {step === 3 && <><h1 data-in>Where should Latch think?</h1><Choices options={AI} onPick={(a) => { setAi(a === 'yes'); next(); }} /></>}
      {step === 4 && <form className="stack" onSubmit={(e) => { e.preventDefault(); create(); }}><h1 data-in>What should we call you?</h1><div data-in><TextField label="Name" value={name} onChange={setName} max={32} autoFocus /></div>{error && <p className="error" role="alert">{error}</p>}<button className="primary big" disabled={!name.trim()} data-in>Continue</button></form>}
      {step === 5 && <><h1 data-in>Pick your own PIN</h1><p className="muted" data-in>Four digits nobody else here uses. Until you choose, it is {DEFAULT_PIN}.</p><div data-in><PinPad label="New PIN" busy={busy} error={error} onDone={(pin) => void save(pin)} /></div></>}
    </Frame>
  );
}

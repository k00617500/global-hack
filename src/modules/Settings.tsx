import { useState } from 'react';
import { ordersFor, threadsFor } from '../shop/access.ts';
import { SHOP } from '../shop/catalog.ts';
import { checkPin, removePin, setPin } from '../shop/pins.ts';
import { removePerson, renamePerson, resetShop, saveShop, updatePerson } from '../shop/store.ts';
import { once, PinPad, Segments, TextField, Toggle } from '../ui/fields.tsx';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { Sheet, useToast } from '../ui/Overlay.tsx';
import { useLook } from '../ui/Theme.tsx';
import { useSound } from '../ui/Sound.tsx';
import { ROLE_NAMES, useDesk } from './nav.tsx';
import { CHIPS, Face } from './Shell.tsx';

type Tab = 'you' | 'look' | 'latch' | 'shop' | 'data' | 'keys';
const KEYS: readonly (readonly [string, string])[] = [
  ['Ctrl K', 'Ask Latch'], ['Ctrl ,', 'Settings'], ['Right-click', 'Menu for orders, designs, products and materials'], ['Ctrl Z', 'Undo in the studio'], ['Ctrl C, X, V', 'Copy, cut and paste layers or pictures'],
  ['Ctrl D', 'Duplicate a layer'], ['Delete', 'Remove the chosen layers'], ['Arrows', 'Nudge a layer, with Shift for ten'], ['[ and ]', 'Send a layer back or forward'], ['T and B', 'Add text, or draw'], ['Shift and pull', 'Stretch a corner freely'],
];
const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.');

function NewPin({ id, onClose }: { readonly id: string; readonly onClose: () => void }) {
  const say = useToast();
  const [known, setKnown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (work: () => Promise<void>) => { setBusy(true); setError(''); try { await work(); } catch (e) { setError(message(e)); } finally { setBusy(false); } };
  return <Sheet title={known ? 'Pick a new PIN' : 'Your PIN now'} onClose={onClose}><div className="pin-sheet">
    {known ? <PinPad key="new" label="New PIN" busy={busy} error={error} onDone={(pin) => void run(async () => { await setPin(id, pin); say('PIN changed'); onClose(); })} />
      : <PinPad key="old" label="Current PIN" busy={busy} error={error} onDone={(pin) => void run(async () => { await checkPin(id, pin); setKnown(true); })} />}</div></Sheet>;
}
function You() {
  const { me, leave, framed } = useDesk();
  const say = useToast();
  const [name, setName] = useState(me.name);
  const [tint, setTint] = useState(me.tint % CHIPS.length);
  const [error, setError] = useState('');
  const [pin, setPinOpen] = useState(false);
  const [sure, setSure] = useState(false);
  const same = name.trim() === me.name && tint === me.tint % CHIPS.length;
  const remove = async () => { try { await removePin(me.id); removePerson(me.id); leave(); } catch (e) { say(message(e), 'alert'); } };
  return (
    <section className="panel"><h2>You</h2>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); try { renamePerson(me.id, name, tint); setError(''); say('Saved'); } catch (x) { setError(message(x)); } }}>
        <div className="setting-me"><Face person={{ name: name || me.name, tint }} size={60} /><div><b>{me.name}</b><small className="muted">{ROLE_NAMES[me.role]}</small></div></div>
        <TextField label="Name" value={name} max={32} onChange={setName} /><fieldset className="tints"><legend className="field-label">Colour</legend>{CHIPS.map(([back, front], i) => <label key={back} style={{ background: back, color: front }}><input type="radio" name="tint" checked={tint === i} onChange={() => setTint(i)} /><span className="sr-only">Colour {i + 1}</span>{tint === i && <Icon name="check" />}</label>)}</fieldset>
        {error && <p className="error" role="alert">{error}</p>}<div><button className="primary" disabled={same || !name.trim()}>Save</button></div>
      </form>
      {!me.demo && <div className="setting"><div><b>PIN</b><small>Keeps people apart on a shared screen. It is not a password.</small></div><button type="button" onClick={() => setPinOpen(true)}>Change PIN</button></div>}
      <div className="setting"><div><b>{framed ? 'Close the demo' : 'Sign out'}</b><small>Your work stays in this browser.</small></div><button type="button" onClick={leave}><Icon name="out" /> {framed ? 'Close' : 'Sign out'}</button></div>
      {!me.demo && <div className="setting"><div><b>Delete this profile</b><small>{sure ? 'Your name and designs go for good. Orders stay in the shop’s books.' : 'Removes your name, PIN and designs from this browser.'}</small></div><button type="button" className="danger" onClick={once(() => (sure ? void remove() : setSure(true)))}>{sure ? 'Yes, delete it' : 'Delete'}</button></div>}
      {pin && <NewPin id={me.id} onClose={() => setPinOpen(false)} />}
    </section>
  );
}
function LookPage() {
  const [look, change] = useLook();
  const [sound, setSound] = useSound();
  return (
    <section className="panel"><h2>Look</h2>
      <div className="setting"><div><b>Text size</b></div><Segments label="Text size" value={look.size} options={[{ value: 'normal', label: 'Normal' }, { value: 'large', label: 'Larger' }]} onChange={(size) => change({ size })} /></div>
      <Toggle label="Less motion" note="Turns off transitions and the moving backgrounds." on={look.calm} onChange={(calm) => change({ calm })} />
      <Toggle label="Interface sounds" note="Quiet click and hover tones. Audio starts only after you interact with the page." on={sound} onChange={setSound} />
    </section>
  );
}
function LatchPage() {
  const { me, db } = useDesk();
  return (
    <section className="panel"><h2>Latch</h2>
      {me.role === 'customer' ? <Toggle label="Ask me before a replacement" note="If an order is confirmed dead, Latch waits for your yes before it sends a new one. Applies to your next order." on={me.prefs.pace === 'ask'} onChange={(on) => updatePerson(me.id, { pace: on ? 'ask' : 'act' })} />
        : <Toggle label="Start the next clear job" note="When the press has been free for 20 seconds. Paused jobs never start." on={(db.shop ?? SHOP).auto} onChange={(auto) => saveShop({ auto })} />}
      <Toggle label="Use Mistral for open questions" note="Sends your question, order facts and job titles. People’s names and PINs are never sent. Off means answers come from this device." on={me.prefs.ai} onChange={(ai) => updatePerson(me.id, { ai })} />
      <Toggle label="Notices" note="Short messages at the top of the screen. What needs you still shows on Today." on={!me.prefs.quiet} onChange={(on) => updatePerson(me.id, { quiet: !on })} />
    </section>
  );
}
function ShopPage() {
  const { db } = useDesk();
  const say = useToast();
  const shop = db.shop ?? SHOP;
  const [name, setName] = useState(shop.name);
  const [address, setAddress] = useState(shop.address);
  return (
    <section className="panel"><h2>Shop</h2>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (saveShop({ name: name.trim() || SHOP.name, address: address.trim() })) say('Saved. New invoices show it.'); }}>
        <TextField label="Shop name" value={name} max={40} onChange={setName} /><TextField label="Address" value={address} max={90} onChange={setAddress} />
        <div><button className="primary" disabled={name.trim() === shop.name && address.trim() === shop.address}>Save</button></div>
      </form>
    </section>
  );
}
function DataPage() {
  const { db, me, go } = useDesk();
  const say = useToast();
  const [sure, setSure] = useState(false);
  const used = JSON.stringify(db).length;
  const save = () => {
    const threads = new Set(threadsFor(db, me));
    const mine = { person: me.name, role: me.role, prefs: me.prefs, orders: ordersFor(db, me), designs: db.designs.filter((d) => d.owner === me.id), messages: db.messages.filter((m) => threads.has(m.thread)), ...(me.role === 'customer' ? {} : { stock: db.stock, purchases: db.purchases ?? [], moves: db.moves ?? [], products: db.products ?? [] }) };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(mine, null, 2)], { type: 'application/json' }));
    a.download = 'latch-data.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  return (
    <section className="panel"><h2>Data</h2>
      <p className="muted">Everything is kept in this browser. Clearing its storage removes it.</p>
      <div className="setting"><div><b>Space used</b><small>{(used / 1024 / 1024).toFixed(1)} MB of about 5 MB. Pictures take the most.</small></div>{me.role === 'customer' && <button type="button" onClick={() => go('designs')}>Designs</button>}</div>
      <div className="setting"><div><b>Download a copy</b><small>What you can see here, as one file. The start page can bring your profile and designs back from it. PINs are left out.</small></div><button type="button" onClick={save}><Icon name="save" /> Download</button></div>
      {me.demo && <div className="setting"><div><b>Reset the demo</b><small>{sure ? 'Orders, messages and stock changes by Mara, Ines and Theo go for good.' : 'Puts the invented people back to the start. Real profiles, products and shop details stay.'}</small></div><button type="button" className="danger" onClick={once(() => { if (!sure) { setSure(true); return; } setSure(false); if (resetShop()) say('The demo shop is fresh again'); })}>{sure ? 'Yes, reset it' : 'Reset'}</button></div>}
    </section>
  );
}
export function Settings() {
  const { me } = useDesk();
  const [tab, setTab] = useState<Tab>('you');
  const tabs: readonly (readonly [Tab, string, IconName])[] = [['you', 'You', 'user'], ['look', 'Look', 'eye'], ['latch', 'Latch', 'spark'], ...(me.role === 'shop' ? [['shop', 'Shop', 'till'] as const] : []), ['data', 'Data', 'save'], ['keys', 'Shortcuts', 'more']];
  return (
    <>
      <header className="page-head" data-in><h1>Settings</h1></header>
      <div className="settings" data-in>
        <nav className="settings-nav" aria-label="Settings">{tabs.map(([id, label, icon]) => <button key={id} type="button" aria-current={id === tab ? 'page' : undefined} onClick={() => setTab(id)}><Icon name={icon} /> {label}</button>)}</nav>
        {tab === 'you' ? <You /> : tab === 'look' ? <LookPage /> : tab === 'latch' ? <LatchPage /> : tab === 'shop' ? <ShopPage /> : tab === 'data' ? <DataPage />
          : <section className="panel"><h2>Shortcuts</h2><dl className="shortcuts">{KEYS.map(([k, what]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{what}</dd></div>)}</dl></section>}
      </div>
    </>
  );
}

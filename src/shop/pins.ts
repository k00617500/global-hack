/**
 * Four-digit PINs for a shared counter screen. They tell people apart on one device; they are not
 * server security, because everything here lives in this browser.
 */
interface PinRecord { readonly id: string; readonly salt: string; readonly digest: string; readonly failures: number; readonly retryAt: number }
const KEY = 'latch.pins.v1';
export const DEFAULT_PIN = '0000';
/** The invented people open with these, and the start page shows them. */
export const DEMO_PINS: Readonly<Record<string, string>> = { 'demo-mara': '1111', 'demo-oskar': '2222', 'demo-ines': '3333', 'demo-theo': '4444', 'demo-juno': '5555' };
export const demoOf = (pin: string) => Object.keys(DEMO_PINS).find((id) => DEMO_PINS[id] === pin);
const validPin = (pin: string) => /^\d{4}$/.test(pin);

async function derive(pin: string, salt: string) {
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', bytes.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 310_000, salt: bytes.encode(salt) }, key, 256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
const isRecord = (r: unknown): r is PinRecord => {
  const v = r as PinRecord | null;
  return !!v && typeof v.id === 'string' && typeof v.salt === 'string' && typeof v.digest === 'string' && Number.isFinite(v.failures) && Number.isFinite(v.retryAt);
};
/** One tab at a time, so two people cannot claim the same PIN in the same moment. */
async function locked<T>(work: (records: readonly PinRecord[], save: (next: readonly PinRecord[]) => void) => Promise<T>): Promise<T> {
  if (!globalThis.crypto?.subtle || !navigator.locks) throw new Error('Open Latch on localhost or HTTPS to use PINs.');
  return navigator.locks.request(KEY, async () => {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(raw) || !raw.every(isRecord)) throw new Error('Saved PINs are unreadable. Clear this site’s storage to start again.');
    return work(raw, (next) => localStorage.setItem(KEY, JSON.stringify(next)));
  }) as Promise<T>;
}

export const setPin = (id: string, pin: string) => locked(async (records, save) => {
  if (!validPin(pin)) throw new Error('Enter four digits.');
  if (pin === DEFAULT_PIN) throw new Error('0000 is the starter PIN. Choose another.');
  if (demoOf(pin)) throw new Error('That PIN opens a demo account. Choose another.');
  const others = records.filter((r) => r.id !== id);
  const same = await Promise.all(others.map(async (r) => (await derive(pin, r.salt)) === r.digest));
  if (same.includes(true)) throw new Error('Someone here already uses that PIN. Choose another.');
  const salt = crypto.randomUUID();
  save([...others, { id, salt, digest: await derive(pin, salt), failures: 0, retryAt: 0 }]);
});

export const removePin = (id: string) => locked(async (records, save) => save(records.filter((r) => r.id !== id)));

/** Returns true when the person still has the starter PIN. */
export const checkPin = (id: string, pin: string, now = Date.now()) => locked(async (records, save) => {
  const record = records.find((r) => r.id === id);
  if (!record) {
    const starter = DEMO_PINS[id] ?? DEFAULT_PIN;
    if (pin !== starter) throw new Error(`That PIN is not right. This profile must start with ${starter}.`);
    return true;
  }
  const put = (change: Partial<PinRecord>) => save(records.map((r) => (r === record ? { ...r, ...change } : r)));
  if (record.retryAt > now) throw new Error(`Too many tries. Wait ${Math.ceil((record.retryAt - now) / 1000)} seconds.`);
  if (!validPin(pin) || (await derive(pin, record.salt)) !== record.digest) {
    const failures = record.failures + 1;
    // Half a minute after the fifth miss, then twice as long each time, up to a quarter of an hour.
    const rest = failures < 5 ? 0 : Math.min(900, 30 * 2 ** (failures - 5));
    put({ failures, retryAt: rest ? now + rest * 1000 : 0 });
    throw new Error(rest ? `Too many tries. Wait ${rest < 60 ? `${rest} seconds` : `${rest / 60} min`}.` : 'That PIN is not right.');
  }
  if (record.failures) put({ failures: 0, retryAt: 0 });
  return false;
});

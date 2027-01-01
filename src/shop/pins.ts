/**
 * Four-digit PINs for a shared counter screen. They tell people apart on one device; they are not
 * server security, because everything here lives in this browser.
 */
interface PinRecord { readonly id: string; readonly salt: string; readonly digest: string; readonly failures: number; readonly retryAt: number }
const KEY = 'latch.pins.v1';
export const DEFAULT_PIN = '0000';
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
  const others = records.filter((r) => r.id !== id);
  const same = await Promise.all(others.map(async (r) => (await derive(pin, r.salt)) === r.digest));
  if (same.includes(true)) throw new Error('Someone here already uses that PIN. Choose another.');
  const salt = crypto.randomUUID();
  save([...others, { id, salt, digest: await derive(pin, salt), failures: 0, retryAt: 0 }]);
});

/** Returns true when the person still has the starter PIN. */
export const checkPin = (id: string, pin: string, now = Date.now()) => locked(async (records, save) => {
  const record = records.find((r) => r.id === id);
  if (!record) {
    if (pin !== DEFAULT_PIN) throw new Error('That PIN is not right. New profiles start with 0000.');
    return true;
  }
  const put = (change: Partial<PinRecord>) => save(records.map((r) => (r === record ? { ...r, ...change } : r)));
  if (record.retryAt > now) throw new Error(`Too many tries. Wait ${Math.ceil((record.retryAt - now) / 1000)} seconds.`);
  if (!validPin(pin) || (await derive(pin, record.salt)) !== record.digest) {
    const failures = record.failures + 1;
    put(failures >= 5 ? { failures: 0, retryAt: now + 30_000 } : { failures });
    throw new Error(failures >= 5 ? 'Too many tries. Wait 30 seconds.' : 'That PIN is not right.');
  }
  if (record.failures) put({ failures: 0, retryAt: 0 });
  return false;
});

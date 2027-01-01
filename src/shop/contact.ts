/** How the shop reaches a person. All of it is optional, stays in this browser. Only the chosen language reaches a model. */
import { LANGUAGES } from './languages.ts';
import type { Contact, Person } from './types.ts';

export const CONTACT_FIELDS: readonly (readonly [keyof Contact, string, number])[] = [
  ['language', 'Main language', 30], ['phone', 'Phone', 30], ['email', 'Email', 80], ['address', 'Address', 120],
];
/** Only text, trimmed and cut to length; empty fields are left out. */
export function cleanContact(value: unknown): Contact | undefined {
  const raw = (value ?? {}) as Record<string, unknown>;
  const kept = CONTACT_FIELDS.flatMap(([key, , max]) => {
    let text = typeof raw[key] === 'string' ? (raw[key] as string).trim().slice(0, max) : '';
    // Typed before this was a list.
    if (key === 'language' && text) text = /^tagalog$/i.test(text) ? 'Filipino' : LANGUAGES.find((n) => n.toLowerCase() === text.toLowerCase()) ?? text;
    return text ? [[key, text] as const] : [];
  });
  return kept.length ? Object.fromEntries(kept) : undefined;
}
/** Invented details for the invented customers. */
const DEMO: Readonly<Record<string, Contact>> = {
  'demo-mara': { language: 'English', phone: '+1 555 0142', email: 'mara@example.com', address: '14 Lantern Row, Eastvale' },
  'demo-oskar': { language: 'Swedish', phone: '+1 555 0177', email: 'oskar@example.com', address: '3 Harbour Steps, Eastvale' },
};
export const contactOf = (p: Person): Contact | undefined => p.contact ?? (p.demo ? DEMO[p.id] : undefined);

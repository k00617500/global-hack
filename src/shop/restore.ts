import { cleanContact } from './contact.ts';
import { addPerson, current, saveDesign } from './store.ts';
import type { Person } from './types.ts';

const IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const LIMIT = 6_000_000;
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const size = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 20_000 ? Math.round(v) : 0);

/**
 * Brings a person back from the copy they downloaded in Settings. Only the profile and its designs are
 * read, and every field is checked. Orders stay behind: an order that came back from a file could be
 * printed a second time.
 */
export async function restoreProfile(file: Blob): Promise<{ readonly person: Person; readonly designs: number }> {
  if (file.size > LIMIT) throw new Error('That file is too big to be a Klərvoians copy.');
  let raw: Record<string, unknown>;
  try { raw = JSON.parse(await file.text()) as Record<string, unknown>; } catch { throw new Error('That is not a Klərvoians copy. Choose latch-data.json.'); }
  const name = text(raw?.person, 32);
  const role = raw?.role === 'shop' || raw?.role === 'staff' ? raw.role : 'customer';
  if (!name || !Array.isArray(raw.designs)) throw new Error('That is not a Klərvoians copy. Choose latch-data.json.');
  const prefs = (raw.prefs ?? {}) as Record<string, unknown>;
  const contact = cleanContact(raw.contact);
  const person = addPerson({ name, role, ...(contact ? { contact } : {}), prefs: { focus: text(prefs.focus, 20), pace: prefs.pace === 'act' ? 'act' : 'ask', ai: prefs.ai === true } });
  let designs = 0;
  // The copy lists the newest first and each save goes on top, so the oldest is saved first.
  for (const d of (raw.designs.slice(0, 40) as Record<string, unknown>[]).reverse()) {
    const image = text(d?.image, LIMIT);
    const width = size(d?.width);
    const height = size(d?.height);
    if (!IMAGE.test(image) || !width || !height) continue;
    const inks = (Array.isArray(d.inks) ? d.inks as Record<string, unknown>[] : []).filter((i) => /^#[0-9a-f]{6}$/i.test(String(i?.hex)) && Number.isFinite(i?.share)).slice(0, 12).map((i) => ({ hex: String(i.hex), share: Number(i.share) }));
    saveDesign({ owner: person.id, name: text(d.name, 40) || 'Picture', image, width, height, inks, coverage: Number.isFinite(d.coverage) ? Math.min(1, Math.max(0, Number(d.coverage))) : 0 });
    designs++;
  }
  // Counted from the shop, since a full browser lets older pictures go.
  return { person, designs: Math.min(designs, current().designs.filter((d) => d.owner === person.id).length) };
}

import { INK_NAMES } from './catalog.ts';
import { parseGuide, type Guided } from './guide.ts';
import { revise, type Config, type Edit, type Intent } from '../engine/operation.ts';

/** Same origin only. The key stays on the server and is never part of the page. */
const URL = '/api/latch';
export interface ModelReply { readonly text: string; readonly model: string; readonly why: string }

let known: Promise<{ readonly ai: boolean; readonly ocr: boolean }> | undefined;
export const abilities = () => (known ??= fetch(URL).then(async (r) => {
  const body: unknown = r.ok && r.headers.get('content-type')?.includes('json') ? await r.json() : null;
  const b = body as { ai?: unknown; ocr?: unknown } | null;
  if (!b) known = undefined;
  return { ai: b?.ai === true, ocr: b?.ocr === true };
}).catch(() => {
  known = undefined; // One dropped request should not turn the model off until the next reload.
  return { ai: false, ocr: false };
}));

async function post(path: string, body: BodyInit, type: string): Promise<Record<string, unknown>> {
  const res = await fetch(URL + path, {
    method: 'POST', headers: { 'Content-Type': type, 'X-Latch': '1' }, body,
    // Reading a photo runs on this computer and may be slow. A model question may not hold the page that long.
    ...(path ? {} : { signal: AbortSignal.timeout(30_000) }),
  }).catch(() => { throw new Error('Klərvoians did not answer.'); });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Klərvoians did not answer.');
  return data;
}
export async function askModel(question: string, facts: string): Promise<ModelReply> {
  const d = await post('', JSON.stringify({ task: 'chat', question: question.slice(0, 400), facts }), 'application/json');
  return { text: String(d.text ?? ''), model: String(d.model ?? ''), why: String(d.why ?? '') };
}
/** One turn of the front page's scenario chat. Nothing is returned when the answer cannot be used. */
export async function askGuide(message: string, facts: string, presses: readonly string[]): Promise<Guided | undefined> {
  if (!(await abilities()).ai) return undefined;
  const d = await post('', JSON.stringify({ task: 'guide', question: message.slice(0, 400), facts }), 'application/json');
  return parseGuide(String(d.text ?? ''), presses);
}
/** The words read out by Gemini, as WAV bytes. */
export async function speech(text: string): Promise<ArrayBuffer> {
  const d = await post('', JSON.stringify({ task: 'speak', text }), 'application/json');
  return Uint8Array.from(atob(String(d.audio ?? '')), (c) => c.charCodeAt(0)).buffer;
}
const GOALS = ['switch', 'keep', 'stop', 'hold', 'clarify'] as const;
/** A model's reading of a message is a suggestion. The person confirms it before it counts, and
 * only they can say whether the original may be cancelled: a model never grants that for them. */
export async function readMessage(text: string, ink: string): Promise<Edit & { readonly model: string }> {
  const d = await post('', JSON.stringify({ task: 'read', question: text.slice(0, 400), facts: `Original ink: ${ink}. Inks the shop has: ${INK_NAMES.join(', ')}.` }), 'application/json');
  let raw: { goal?: unknown; artwork?: unknown };
  try { raw = (JSON.parse(String(d.text)) ?? {}) as typeof raw; } catch { raw = {}; } // Cut-off or chatty text reads as unclear.
  const goal = GOALS.find((g) => g === raw.goal) ?? 'clarify';
  // Only a clear switch carries an ink: an unsure reading must never become an approve key.
  const artwork = goal === 'switch' ? INK_NAMES.find((n) => n.toLowerCase() === String(raw.artwork ?? '').toLowerCase()) : undefined;
  if (goal === 'switch' && (!artwork || artwork.toLowerCase() === ink.toLowerCase())) return { text, goal: 'clarify', model: String(d.model) };
  return { text, goal, ...(artwork ? { artwork } : {}), ...(goal === 'switch' || goal === 'stop' ? { cancel: false } : {}), model: String(d.model) };
}
/** The same step without a model: fixed phrases only, and only inks this shop has. */
export function readLocally(text: string, config: Config, last: Intent): Edit {
  const { goal, preferred, cancel } = revise(config, last, { text });
  // A plain "stop" is a new, complete instruction. It ends an earlier "do not cancel".
  if (/^\s*stop( printing)?[.!\s]*$/i.test(text)) return { text, goal: 'stop', cancel: true };
  const leave = cancel ? {} : { cancel };
  if (goal !== 'switch') return { text, goal, ...leave };
  const artwork = INK_NAMES.find((n) => n.toLowerCase() === preferred.toLowerCase());
  return artwork ? { text, goal, artwork, ...leave } : { text, goal: 'clarify' };
}
export const readImage = async (image: Blob) => String((await post('/ocr', image, image.type)).text ?? '').trim();

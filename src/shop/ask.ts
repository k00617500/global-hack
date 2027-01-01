import { INK_NAMES } from './catalog.ts';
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
  const res = await fetch(URL + path, { method: 'POST', headers: { 'Content-Type': type, 'X-Latch': '1' }, body });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Latch did not answer.');
  return data;
}
export async function askModel(question: string, facts: string): Promise<ModelReply> {
  const d = await post('', JSON.stringify({ task: 'chat', question: question.slice(0, 400), facts }), 'application/json');
  return { text: String(d.text ?? ''), model: String(d.model ?? ''), why: String(d.why ?? '') };
}
const GOALS = ['switch', 'keep', 'stop', 'hold', 'clarify'] as const;
/** A model's reading of a message is a suggestion. The person confirms it before it counts, and
 * only they can say whether the original may be cancelled: a model never grants that for them. */
export async function readMessage(text: string, ink: string): Promise<Edit & { readonly model: string }> {
  const d = await post('', JSON.stringify({ task: 'read', question: text.slice(0, 400), facts: `Original ink: ${ink}. Inks the shop has: ${INK_NAMES.join(', ')}.` }), 'application/json');
  const raw = (JSON.parse(String(d.text)) ?? {}) as { goal?: unknown; artwork?: unknown };
  const goal = GOALS.find((g) => g === raw.goal) ?? 'clarify';
  const artwork = INK_NAMES.find((n) => n.toLowerCase() === String(raw.artwork ?? '').toLowerCase());
  if (goal === 'switch' && (!artwork || artwork.toLowerCase() === ink.toLowerCase())) return { text, goal: 'clarify', model: String(d.model) };
  return { text, goal, ...(artwork ? { artwork } : {}), ...(goal === 'switch' ? { cancel: false } : goal === 'stop' ? { cancel: true } : {}), model: String(d.model) };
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

import { answer, parseAsk, RouterError, type Keys } from '../server/router.js';

const keys = (): Keys => ({ mistral: process.env.MISTRAL_API_KEY });
const json = (status: number, body: object) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

// Best effort only: each warm copy of this function counts for itself. Set a spending limit at Mistral too.
const WINDOW = 60_000;
const PER_PERSON = 12;
const PER_COPY = 80;
let hits: { readonly who: string; readonly at: number }[] = [];
function allowed(who: string, now: number) {
  hits = hits.filter((h) => now - h.at < WINDOW);
  if (hits.length >= PER_COPY || hits.filter((h) => h.who === who).length >= PER_PERSON) return false;
  hits = [...hits, { who, at: now }];
  return true;
}
export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method === 'GET') {
      const k = keys();
      return json(200, { ai: Boolean(k.mistral), ocr: false });
    }
    if (request.method !== 'POST') return json(405, { error: 'Use POST.' });
    const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
    if (!host || request.headers.get('origin') !== `https://${host}` || request.headers.get('x-latch') !== '1') return json(403, { error: 'Ask from the Latch page.' });
    if (!allowed(request.headers.get('x-real-ip') ?? 'unknown', Date.now())) return json(429, { error: 'Latch needs a minute. Try again shortly.' });
    try {
      if (Number(request.headers.get('content-length')) > 32_000) throw new RouterError(413, 'That is too long.');
      const body = await request.text();
      if (body.length > 8000) throw new RouterError(413, 'That is too long.');
      let data: unknown;
      try { data = JSON.parse(body); } catch { throw new RouterError(400, 'The question could not be read.'); }
      return json(200, await answer(parseAsk(data), keys()));
    } catch (e) {
      return e instanceof RouterError ? json(e.status, { error: e.message }) : json(500, { error: 'Latch could not finish that.' });
    }
  },
};

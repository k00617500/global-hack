import { afterEach, describe, expect, it, vi } from 'vitest';
import api from '../api/latch.ts';
import { answer, parseAsk, route , parseSpeech, speak } from '../server/router.ts';

const ask = { task: 'chat', question: 'Where is my order?', facts: 'LT-1 printing' } as const;
const says = (text: string) => Response.json({ choices: [{ message: { content: text } }] });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('model router', () => {
  it('sends simple questions to the fast model and harder ones to the larger model', () => {
    expect(route(ask).models[0]).toBe('mistral-small-latest');
    expect(route({ ...ask, question: 'Why this press order?' }).models[0]).toBe('mistral-medium-latest');
  });
  it('moves on when a model fails', async () => {
    const calls: string[] = [];
    const fake = vi.fn(async (_: unknown, init?: RequestInit) => {
      calls.push(JSON.parse(String(init?.body)).model);
      return calls.length === 1 ? new Response('secret detail', { status: 500 }) : says(' On the press. ');
    });
    const a = await answer(ask, { mistral: 'k' }, fake as typeof fetch);
    expect(a).toMatchObject({ text: 'On the press.', model: 'mistral-medium-latest' });
    expect(calls).toEqual(['mistral-small-latest', 'mistral-medium-latest']);
  });
  it('gives the scenario chat its own instructions and asks for JSON', async () => {
    let sent = '';
    const fake = (async (_: unknown, init: RequestInit) => { sent = String(init.body); return Response.json({ choices: [{ message: { content: '{"reply":"Hi"}' } }] }); }) as typeof fetch;
    await answer(parseAsk({ task: 'guide', question: 'hello', facts: 'Step now: product.' }), { mistral: 'k' }, fake);
    expect(sent).toContain('building a test case');
    expect(sent).toContain('json_object');
  });
  it.each([401, 403, 500])('says only that the service is unavailable on %i', async (status) => {
    const fake = (async () => new Response('org_123 key', { status })) as typeof fetch;
    await expect(answer(ask, { mistral: 'k' }, fake)).rejects.toThrow('The AI service is not available right now.');
  });
  it('says when the account needs payment', async () => {
    const fake = (async () => new Response('org_123 key', { status: 402 })) as typeof fetch;
    await expect(answer(ask, { mistral: 'k' }, fake)).rejects.toThrow('The AI service account needs payment before it can answer.');
  });
  it('never repeats a provider error', async () => {
    const fake = (async () => new Response('org_123 quota', { status: 429 })) as typeof fetch;
    await expect(answer(ask, { mistral: 'k' }, fake)).rejects.toThrow('The AI service has reached its limit for now.');
    await expect(answer(ask, {}, fake)).rejects.toMatchObject({ status: 503 });
  });
  it.each([null, {}, { ...ask, task: 'run' }, { ...ask, question: ' ' }, { ...ask, question: 'x'.repeat(401) }, { ...ask, facts: 'x'.repeat(6001) }, { ...ask, facts: 1 }])('refuses a bad request %#', (b) => expect(() => parseAsk(b)).toThrow());
});

describe('Gemini keys', () => {
  const gemini = (text: string) => Response.json({ candidates: [{ content: { parts: [{ text: 'thinking', thought: true }, { text }] } }] });
  it('tries each key in turn, then Mistral, with the key in a header', async () => {
    const seen: string[] = [];
    const fake = (async (url: string | URL | Request, init?: RequestInit) => {
      const headers = init!.headers as Record<string, string>;
      seen.push(headers['x-goog-api-key'] ?? 'mistral');
      expect(String(url)).not.toContain('key-');
      return headers['x-goog-api-key'] === 'key-b' ? gemini('Hello') : new Response('', { status: 403 });
    }) as typeof fetch;
    await expect(answer(ask, { gemini: 'key-a, key-b', mistral: 'k' }, fake)).resolves.toMatchObject({ text: 'Hello' });
    expect(seen).toEqual(['key-a', 'key-b']);
    seen.length = 0;
    await expect(answer(ask, { gemini: 'key-a', mistral: 'k' }, fake)).rejects.toThrow('not available');
    expect(seen).toEqual(['key-a', 'mistral']);
  });
});

describe('a provider that does not answer', () => {
  it('tries the other Gemini model once, never the other keys on the silent one, then moves on', async () => {
    const seen: string[] = [];
    const fake = (async (url: string | URL | Request) => {
      const model = /models\/([^:]+):/.exec(String(url))?.[1];
      if (model) { seen.push(model); throw new Error('timeout'); }
      seen.push('mistral');
      return says('Hello');
    }) as typeof fetch;
    await expect(answer(ask, { gemini: 'a,b,c,d', mistral: 'k' }, fake)).resolves.toMatchObject({ text: 'Hello' });
    expect(seen).toEqual(['gemini-3.5-flash-lite', 'gemini-flash-latest', 'mistral']);
  });
});

describe('four keys out of quota', () => {
  it.each([429, 404, 400])('still reaches Mistral on %i', async (status) => {
    const fake = (async (url: string | URL | Request) => (String(url).includes('googleapis') ? new Response('', { status }) : says('Hello'))) as typeof fetch;
    await expect(answer(ask, { gemini: 'a,b,c,d', mistral: 'k' }, fake)).resolves.toMatchObject({ text: 'Hello' });
  });
});

describe('/api/latch', () => {
  const post = (body: unknown, headers: Record<string, string> = {}) => api.fetch(new Request('https://latch.test/api/latch', {
    method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: { host: 'latch.test', origin: 'https://latch.test', 'x-latch': '1', 'x-real-ip': '1', ...headers },
  }));
  it('only answers the Klərvoians page', async () => {
    expect((await post(ask, { origin: 'https://evil.test' })).status).toBe(403);
    expect((await post(ask, { 'x-latch': '' })).status).toBe(403);
    expect((await api.fetch(new Request('https://latch.test/api/latch', { method: 'PUT' }))).status).toBe(405);
  });
  it('rejects nonsense and oversized bodies', async () => {
    expect((await post('{', { 'x-real-ip': '2' })).status).toBe(400);
    expect((await post('x'.repeat(8001), { 'x-real-ip': '2' })).status).toBe(413);
  });
  it('answers, limits each caller, and never shows the key', async () => {
    vi.stubEnv('MISTRAL_API_KEY', 'test-key');
    vi.stubGlobal('fetch', async () => says('Hello'));
    const status = await (await api.fetch(new Request('https://latch.test/api/latch'))).text();
    expect(status).not.toContain('test-key');
    const codes: number[] = [];
    for (let i = 0; i < 13; i++) codes.push((await post(ask, { 'x-real-ip': '3' })).status);
    expect(codes).toEqual([...Array<number>(12).fill(200), 429]);
  });
});

describe('reading aloud', () => {
  const wav = (data: string) => new Response(JSON.stringify({ steps: [{ type: 'model_output', content: [{ type: 'audio', data }] }] }));
  it('takes the audio from the reply and tries the next key after a failure', async () => {
    let calls = 0;
    const fetcher = (async () => (++calls === 1 ? new Response('', { status: 429 }) : wav('UklGRg=='))) as unknown as typeof fetch;
    await expect(speak('Hello', { gemini: 'a,b' }, fetcher)).resolves.toEqual({ audio: 'UklGRg==' });
    expect(calls).toBe(2);
  });
  it('does not pay again for a result that is only too big', async () => {
    let calls = 0;
    const fetcher = (async () => { calls++; return wav('A'.repeat(4_200_000)); }) as unknown as typeof fetch;
    await expect(speak('Hello', { gemini: 'a,b' }, fetcher)).rejects.toMatchObject({ status: 502 });
    expect(calls).toBe(1);
  });
  it('refuses long or missing text, and says when no key is set', async () => {
    expect(() => parseSpeech({ text: 'x'.repeat(901) })).toThrow();
    expect(() => parseSpeech({})).toThrow();
    await expect(speak('Hello', {})).rejects.toMatchObject({ status: 503 });
  });
});

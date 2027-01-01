import { afterEach, describe, expect, it, vi } from 'vitest';
import api from '../api/latch.ts';
import { answer, parseAsk, route } from '../server/router.ts';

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
  it.each([401, 402, 403, 500])('says only that the service is unavailable on %i', async (status) => {
    const fake = (async () => new Response('org_123 key', { status })) as typeof fetch;
    await expect(answer(ask, { mistral: 'k' }, fake)).rejects.toThrow('The AI service is not available right now.');
  });
  it('never repeats a provider error', async () => {
    const fake = (async () => new Response('org_123 quota', { status: 429 })) as typeof fetch;
    await expect(answer(ask, { mistral: 'k' }, fake)).rejects.toThrow('The AI service has reached its limit for now.');
    await expect(answer(ask, {}, fake)).rejects.toMatchObject({ status: 503 });
  });
  it.each([null, {}, { ...ask, task: 'run' }, { ...ask, question: ' ' }, { ...ask, question: 'x'.repeat(401) }, { ...ask, facts: 'x'.repeat(6001) }, { ...ask, facts: 1 }])('refuses a bad request %#', (b) => expect(() => parseAsk(b)).toThrow());
});

describe('/api/latch', () => {
  const post = (body: unknown, headers: Record<string, string> = {}) => api.fetch(new Request('https://latch.test/api/latch', {
    method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: { host: 'latch.test', origin: 'https://latch.test', 'x-latch': '1', 'x-real-ip': '1', ...headers },
  }));
  it('only answers the Latch page', async () => {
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

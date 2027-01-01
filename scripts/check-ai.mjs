// Says which AI keys in .env.local work. It never prints a key. Run: node scripts/check-ai.mjs
import { readFileSync } from 'node:fs';

const env = Object.fromEntries(readFileSync('.env.local', 'utf8').split(/\r?\n/).flatMap((line) => {
  const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
  return m ? [[m[1], m[2].replace(/^["']|["']$/g, '')]] : [];
}));
const gemini = [env.GEMINI_API_KEY, env.GEMINI_API_KEY1, env.GEMINI_API_KEY2, env.GEMINI_API_KEY3, env.GEMINI_API_KEY4].filter(Boolean).join(',').split(/[\s,]+/).filter(Boolean);
const MEANING = { 200: 'works', 400: 'rejected: the key or request is not valid', 401: 'rejected: wrong key', 402: 'no credit left', 403: 'rejected: no access', 404: 'model not available to this key', 429: 'out of quota for now' };
async function check(name, url, init) {
  try {
    const res = await fetch(url, { ...init, method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20_000) });
    console.log(`${name}: ${MEANING[res.status] ?? 'failed'} (HTTP ${res.status})`);
  } catch { console.log(`${name}: no answer`); }
}
for (const [i, key] of gemini.entries()) {
  await check(`Gemini key ${i + 1}`, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
    headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: 'Say ok' }] }] }),
  });
}
if (env.MISTRAL_API_KEY) {
  await check('Mistral key', 'https://api.mistral.ai/v1/chat/completions', {
    headers: { Authorization: `Bearer ${env.MISTRAL_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'mistral-small-latest', max_tokens: 5, messages: [{ role: 'user', content: 'Say ok' }] }),
  });
}
if (!gemini.length && !env.MISTRAL_API_KEY) console.log('No AI key found in .env.local. Add GEMINI_API_KEY=... and run this again.');

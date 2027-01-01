// Saves your Gemini keys to .env.local for you. Run it yourself: node scripts/set-key.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';

const file = new URL('../.env.local', import.meta.url);
const ask = createInterface({ input: process.stdin, output: process.stdout });
const keys = (await ask.question('Paste your Gemini keys (commas or spaces between them), then press Enter:\n')).split(/[\s,;]+/).filter((k) => k.length > 20);
ask.close();
if (!keys.length) {
  console.log('No key found. Nothing was changed.');
  process.exit(1);
}
const kept = existsSync(file) ? readFileSync(file, 'utf8').split(/\r?\n/).filter((line) => line && !line.startsWith('GEMINI_API_KEY=')) : [];
writeFileSync(file, [...kept, `GEMINI_API_KEY=${keys.slice(0, 4).join(',')}`, ''].join('\n'));
console.log(`Saved ${Math.min(keys.length, 4)} key(s) to .env.local. Now run: node scripts/check-ai.mjs`);

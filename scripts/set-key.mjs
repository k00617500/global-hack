// Saves your Gemini keys to .env.local without showing them. Run it yourself: node scripts/set-key.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

// Beside the project, whichever folder this is run from, so a key never lands somewhere git can see it.
const file = fileURLToPath(new URL('../.env.local', import.meta.url));
const ask = createInterface({ input: process.stdin, output: process.stdout, terminal: true });

// What is pasted stays off the screen and out of the scrollback.
let muted = false;
const show = ask._writeToOutput.bind(ask);
ask._writeToOutput = (text) => { if (!muted) show(text); };

// Lines are gathered until the paste goes quiet, so keys on separate lines are all kept and none spills into the shell.
const answer = await new Promise((done) => {
  const lines = [];
  let quiet;
  ask.on('line', (line) => {
    lines.push(line);
    clearTimeout(quiet);
    // A last key still waiting for its Enter holds the save back.
    if (line.trim()) quiet = setTimeout(() => { if (!ask.line.trim()) done(lines.join(' ')); }, 600);
  });
  // Not question(): it would take the first line for itself and it would never reach the list.
  process.stdout.write('Paste your Gemini keys, then press Enter. They stay hidden.\n');
  muted = true;
});
ask.close();

// "GEMINI_API_KEY1=..." is fine to paste: the name is dropped. Anything else that is not a key stops the save.
const parts = answer.replace(/GEMINI_API_KEY\d*\s*=/g, ' ').split(/[\s,;"']+/).filter(Boolean);
if (!parts.length || parts.length > 4 || parts.some((p) => !/^[\w.-]{21,}$/.test(p))) {
  console.log('That is not one to four keys. Nothing was changed.');
  process.exit(1);
}
const keys = parts;
const old = existsSync(file) ? readFileSync(file, 'utf8').split(/\r?\n/) : [];
// Numbered names go too, or old keys would stay in use beside the new ones.
const kept = old.filter((line) => line && !/^\s*GEMINI_API_KEY\d*\s*=/.test(line));
writeFileSync(file, [...kept, `GEMINI_API_KEY=${keys.join(',')}`].join('\n') + '\n');
console.log(`Saved ${keys.length} key${keys.length > 1 ? 's' : ''} to .env.local.`);

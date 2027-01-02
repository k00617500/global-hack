// Makes the blank product photos with your own Gemini keys. Run it yourself:
//   node --env-file=.env.local scripts/make-mockups.mjs
// Photos land in public/mockups/. One that is already there is skipped. Keys are never printed.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';

const OUT = new URL('../public/mockups/', import.meta.url);
const MODELS = ['gemini-3.1-flash-lite-image', 'gemini-nano-banana-3', 'gemini-2.5-flash-image'];
const ITEMS = {
  poster: 'one blank white paper poster, portrait, slightly curled corners',
  tee: 'one blank white cotton crew-neck T-shirt on a ghost mannequin, straight front view, natural folds',
  tote: 'one blank natural canvas tote bag with two handles, standing upright, straight front view',
  mug: 'one blank white ceramic mug, handle on the right, side view',
  sticker: 'one blank white sticker sheet, flat, straight front view',
  cards: 'a small neat stack of blank white business cards, three-quarter view',
  banner: 'one blank white vinyl roll-up banner on its stand, straight front view',
  box: 'one blank white cardboard gift box with a lid, three-quarter view, no ribbon',
};
const prompt = (item) => `Photorealistic studio product photograph of ${item}. The whole item is visible and centred with margin around it, soft even light. The background is a perfectly flat, uniform chroma-key magenta (#FF00FF) with no shadow, floor or gradient. No person, text, logo or print.`;

const keys = [process.env.GEMINI_API_KEY, process.env.GEMINI_API_KEY1, process.env.GEMINI_API_KEY2, process.env.GEMINI_API_KEY3, process.env.GEMINI_API_KEY4]
  .filter(Boolean).join(',').split(',').map((k) => k.trim()).filter(Boolean);
if (!keys.length) {
  console.error('No Gemini key found. Run: node --env-file=.env.local scripts/make-mockups.mjs');
  process.exit(1);
}

/** The first picture any model and key will give, or the reasons none did. */
async function picture(item) {
  const reasons = new Set();
  for (const model of MODELS) {
    for (const key of keys) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt(item) }] }], generationConfig: { responseModalities: ['IMAGE'] } }),
          signal: AbortSignal.timeout(90_000),
        });
        if (!res.ok) {
          reasons.add(`${model}: HTTP ${res.status}`);
          if (res.status === 404) break; // No key will find a model that is not there.
          continue;
        }
        const part = (await res.json()).candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
        if (part) return { bytes: Buffer.from(part.inlineData.data, 'base64'), type: part.inlineData.mimeType };
        reasons.add(`${model}: answered without a picture`);
      } catch (error) {
        reasons.add(`${model}: ${error.name}`);
      }
    }
  }
  return { reasons: [...reasons] };
}

await mkdir(OUT, { recursive: true });
let missing = 0;
for (const [name, item] of Object.entries(ITEMS)) {
  if (['png', 'jpg', 'webp'].some((ext) => existsSync(new URL(`${name}.${ext}`, OUT)))) {
    console.log(`${name}: already there`);
    continue;
  }
  const made = await picture(item);
  if (!made.bytes) {
    missing += 1;
    console.log(`${name}: not made (${made.reasons.join('; ')})`);
    continue;
  }
  const ext = made.type === 'image/jpeg' ? 'jpg' : made.type === 'image/webp' ? 'webp' : 'png';
  await writeFile(new URL(`${name}.${ext}`, OUT), made.bytes);
  console.log(`${name}: saved public/mockups/${name}.${ext}`);
}
process.exit(missing ? 1 : 0);

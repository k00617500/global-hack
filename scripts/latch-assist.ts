import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import type { Keys } from '../server/router.ts';

const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const ALLOWED_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):\d+$/;

class AssistError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

function reply(res: ServerResponse, status: number, value: object) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

async function readBody(req: IncomingMessage, limit: number) {
  const chunks: Buffer[] = [];
  let size = 0;
  let oversized = false;
  for await (const chunk of req) {
    const part = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += part.length;
    if (size > limit) oversized = true;
    if (!oversized) chunks.push(part);
  }
  if (oversized) throw new AssistError(413, 'The input exceeds the size limit.');
  return Buffer.concat(chunks);
}

function readOcr(image: Buffer, python: string, script: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(python, [script], { timeout: 180_000, maxBuffer: 1024 * 1024, windowsHide: true }, (error, stdout) => {
      if (error) {
        reject(new AssistError(502, 'PaddleOCR could not read the image. Check the local runtime and model files, then try again.'));
        return;
      }
      try {
        const result: { text?: unknown } = JSON.parse(stdout.trim().split('\n').at(-1) ?? '{}');
        if (typeof result.text !== 'string') throw new Error('Invalid OCR result');
        resolve(result.text);
      } catch {
        reject(new AssistError(502, 'PaddleOCR returned an unreadable result.'));
      }
    });
    child.stdin?.on('error', () => {});
    child.stdin?.end(image);
  });
}

/** The same router as api/latch.ts, plus image reading, which needs Python and so runs only on this machine. */
export function latchAssist(root: string, keys: Keys): Plugin {
  const python = process.platform === 'win32' ? join(root, '.venv', 'Scripts', 'python.exe') : join(root, '.venv', 'bin', 'python');
  const script = join(root, 'scripts', 'latch-ocr.py');
  let processing = false;
  return {
    name: 'latch-local-assist',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/latch', async (req, res) => {
        const host = req.headers.host ?? '';
        const origin = req.headers.origin ?? '';
        if (!ALLOWED_ORIGIN.test(`http://${host}`) || (origin && origin !== `http://${host}`)) {
          reply(res, 403, { error: 'This tool accepts only same-origin localhost requests.' });
          return;
        }
        const route = req.url ?? '/';
        if (req.method === 'GET') {
          reply(res, 200, { ai: Boolean(keys.mistral || keys.gemini), ocr: existsSync(python) });
          return;
        }
        if (req.method !== 'POST' || (route !== '/ocr' && route !== '/')) {
          reply(res, 404, { error: 'Unknown request.' });
          return;
        }
        if (origin !== `http://${host}` || req.headers['x-latch'] !== '1') {
          reply(res, 403, { error: 'Ask from the Klərvoians page.' });
          return;
        }
        if (processing) {
          reply(res, 409, { error: 'Klərvoians is still answering the last question.' });
          return;
        }
        processing = true;
        let router: typeof import('../server/router.ts') | undefined;
        try {
          // Loaded on request. Imported above, every edit to it would restart the server under open pages.
          router = await server.ssrLoadModule('/server/router.ts') as typeof import('../server/router.ts');
          if (route === '/') {
            let data: unknown;
            try { data = JSON.parse((await readBody(req, 8000)).toString('utf8')); } catch (e) {
              if (e instanceof AssistError) throw e;
              throw new AssistError(400, 'The question could not be read.');
            }
            const speak = (data as { task?: unknown } | null)?.task === 'speak';
            reply(res, 200, speak ? await router.speak(router.parseSpeech(data), keys) : await router.answer(router.parseAsk(data), keys));
            return;
          }
          if (!existsSync(python)) throw new AssistError(503, 'Image reading is not set up on this computer.');
          if (!['image/png', 'image/jpeg'].includes(req.headers['content-type'] ?? '')) throw new AssistError(415, 'Choose a PNG or JPEG image.');
          reply(res, 200, { text: await readOcr(await readBody(req, MAX_IMAGE_BYTES), python, script) });
        } catch (error) {
          if (error instanceof AssistError || (router && error instanceof router.RouterError)) reply(res, error.status, { error: error.message });
          else reply(res, 500, { error: 'The local assist tool could not finish.' });
        } finally {
          processing = false;
        }
      });
    },
  };
}

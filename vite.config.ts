import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { geminiKeys } from './server/router.ts';
import { latchAssist } from './scripts/latch-assist.ts';

// Relative base works at a domain root and under an XAMPP subfolder.
export default defineConfig(({ command, mode }) => {
  const root = process.cwd();
  const env = command === 'serve' ? loadEnv(mode, root, ['MISTRAL_', 'GEMINI_']) : {};
  return {
    base: './',
    plugins: [
      react(),
      latchAssist(root, { mistral: env.MISTRAL_API_KEY, gemini: geminiKeys(env) }),
    ],
    // Found late, these would force a reload in the middle of someone's visit.
    optimizeDeps: { include: ['react', 'react-dom', 'react-dom/client', 'react/jsx-dev-runtime', 'gsap', 'three', 'qrcode-generator', 'lucide-react'] },
    // Inlined files would be blocked by the font rule in the content security policy.
    build: { chunkSizeWarningLimit: 620, assetsInlineLimit: 0 },
    server: {
      host: 'localhost',
      port: 5173,
      strictPort: true,
      watch: { ignored: ['**/.venv/**'] },
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.venv/**'] },
    },
    preview: { host: 'localhost', port: 4173, strictPort: true },
  };
});

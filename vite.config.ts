import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// base './' so the same build works at a domain root and under an XAMPP subfolder.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});

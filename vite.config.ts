import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function normalizeBase(raw?: string): string {
  if (!raw || raw.trim() === '') return '/';
  let base = raw.trim();
  if (!base.startsWith('/')) base = `/${base}`;
  if (!base.endsWith('/')) base = `${base}/`;
  return base;
}

export default defineConfig({
  base: normalizeBase(process.env.VITE_BASE_PATH),
  plugins: [react()],
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
  },
});

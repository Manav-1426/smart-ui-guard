import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const target = process.env.BUILD_TARGET === 'firefox' ? 'firefox' : 'chrome';

export default defineConfig({
  publicDir: false,
  build: {
    outDir: resolve(__dirname, `dist/${target}`),
    emptyOutDir: false,
    sourcemap: false,
    lib: {
      entry: resolve(__dirname, 'src/content/index.ts'),
      name: 'SmartUiGuardContent',
      formats: ['iife'],
      fileName: () => 'content.js',
    },
    rollupOptions: {
      output: {
        extend: true,
      },
    },
  },
});

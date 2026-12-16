import { configDefaults, defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [
    svelte(),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    globals: true,
    // The Rust crate's build output is not part of the test suite, nor are the end-to-end tests (WebdriverIO runs
    // those against the built app: scripts/e2e/run.sh).
    exclude: [...configDefaults.exclude, 'src-tauri/**', 'e2e/**', '.e2e/**'],
    server: {
      deps: {
        inline: [/svelte/]
      }
    }
  },
  resolve: {
    conditions: process.env.VITEST ? ['browser'] : [],
  }
});

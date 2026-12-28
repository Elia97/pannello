import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const local = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      'astro:actions': local('./test/stubs/astro-actions.ts'),
      'virtual:pannello/sections': local('./test/fixtures/sections.ts'),
    },
  },
  test: {
    environment: 'node',
    // Da happy-dom 21 gli iframe, come quello del canvas, si caricano solo se richiesto.
    environmentOptions: { happyDOM: { settings: { enableIframePageLoading: true } } },
    include: ['src/**/*.test.ts'],
    // Il gate CRAP di fallow legge coverage/coverage-final.json, che scrive il reporter `json`.
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'json'],
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.test.ts',
        'src/virtual.d.ts',
        'src/messages.ts',
        'src/connector-messages.ts',
        'src/upload-messages.ts',
      ],
      thresholds: { lines: 100, functions: 100, statements: 98, branches: 90 },
    },
  },
})

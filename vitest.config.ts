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
    include: ['src/**/*.test.ts'],
    // Il gate CRAP di fallow legge coverage/coverage-final.json, che scrive il reporter `json`.
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'json'],
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/virtual.d.ts', 'src/messages.ts'],
      thresholds: { lines: 100, functions: 100, statements: 98, branches: 90 },
    },
  },
})

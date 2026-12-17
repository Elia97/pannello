import { describe, expect, it } from 'vitest'

import { localStore } from './content-store.ts'
import { resolveStore } from './store.ts'

const LOCAL = new Headers({ host: 'localhost:4321' })

describe('resolveStore', () => {
  it('con la GitHub App configurata scrive su GitHub, anche in locale', () => {
    const env = {
      PANEL_GITHUB_APP_ID: '1',
      PANEL_GITHUB_INSTALLATION_ID: '2',
      PANEL_GITHUB_PRIVATE_KEY: 'key',
      PANEL_GITHUB_REPO: 'owner/site',
    }
    expect(resolveStore(LOCAL, { dev: true, env })?.mode).toBe('github')
  })

  it('senza App scrive sui file solo in sviluppo e da loopback', () => {
    expect(resolveStore(LOCAL, { dev: true, env: {} })).toBe(localStore)
    expect(resolveStore(LOCAL, { dev: false, env: {} })).toBeUndefined()
    expect(resolveStore(new Headers({ host: 'site.example' }), { dev: true, env: {} })).toBeUndefined()
  })

  it('legge le variabili del processo quando non gliene passano', () => {
    expect(resolveStore(new Headers(), { dev: true })).toBeUndefined()
  })
})

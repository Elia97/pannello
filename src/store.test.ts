import { describe, expect, it } from 'vitest'

import { localStore } from './content-store.ts'
import { resolveStore } from './store.ts'

const LOCAL = new Headers({ host: 'localhost:4321' })
const REMOTE = new Headers({ host: 'site.example' })
const env = {
  PANEL_GITHUB_APP_ID: '1',
  PANEL_GITHUB_INSTALLATION_ID: '2',
  PANEL_GITHUB_PRIVATE_KEY: 'key',
  PANEL_GITHUB_REPO: 'owner/site',
}

describe('resolveStore', () => {
  it('con la GitHub App scrive su GitHub, da loopback in sviluppo o con una sessione', () => {
    expect(resolveStore(LOCAL, { dev: true, signedIn: false, env })?.mode).toBe('github')
    expect(resolveStore(REMOTE, { dev: false, signedIn: true, env })?.mode).toBe('github')
  })

  it('da fuori, senza una sessione valida, non risponde nemmeno con la App', () => {
    expect(resolveStore(REMOTE, { dev: false, signedIn: false, env })).toBeUndefined()
    expect(resolveStore(LOCAL, { dev: false, signedIn: false, env })).toBeUndefined()
  })

  it('senza App scrive sui file solo in sviluppo, da loopback o con una sessione', () => {
    expect(resolveStore(LOCAL, { dev: true, signedIn: false, env: {} })).toBe(localStore)
    expect(resolveStore(REMOTE, { dev: true, signedIn: true, env: {} })).toBe(localStore)
    expect(resolveStore(LOCAL, { dev: false, signedIn: false, env: {} })).toBeUndefined()
    expect(resolveStore(REMOTE, { dev: true, signedIn: false, env: {} })).toBeUndefined()
    expect(resolveStore(REMOTE, { dev: false, signedIn: true, env: {} })).toBeUndefined()
  })

  it('legge le variabili del processo quando non gliene passano', () => {
    expect(resolveStore(new Headers(), { dev: true, signedIn: false })).toBeUndefined()
  })
})

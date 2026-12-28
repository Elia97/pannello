import { afterEach, describe, expect, it, vi } from 'vitest'

import { CONNECTOR_ENV, stubConnectorEnv } from '../test/connector.ts'
import { currentConnector, inactiveConnector, readConnector } from './connector.ts'

const site = { route: '/pannello', base: 'https://site.example/' }

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('readConnector', () => {
  it('ricava ogni indirizzo dal sito e dalla rotta del pannello', () => {
    expect(readConnector({ ...site, route: '/admin/' }, CONNECTOR_ENV)).toMatchObject({
      secret: CONNECTOR_ENV.PANEL_CONNECTOR_SECRET,
      issuer: 'https://site.example',
      resource: 'https://site.example/admin/mcp',
      authorizeUrl: 'https://site.example/admin/autorizza',
      tokenUrl: 'https://site.example/admin/token',
      metadataUrl: 'https://site.example/.well-known/oauth-protected-resource/admin/mcp',
    })
  })

  it('senza un segreto lungo, senza l’accesso del pannello o senza il sito non c’è', () => {
    const { PANEL_CONNECTOR_SECRET: _, ...withoutSecret } = CONNECTOR_ENV
    expect(readConnector(site, withoutSecret)).toBeUndefined()
    expect(readConnector(site, { ...CONNECTOR_ENV, PANEL_CONNECTOR_SECRET: 'x'.repeat(31) })).toBeUndefined()
    expect(readConnector(site, { ...CONNECTOR_ENV, PANEL_ALLOWED_EMAILS: '' })).toBeUndefined()
    expect(readConnector({ ...site, base: null }, CONNECTOR_ENV)).toBeUndefined()
  })
})

describe('currentConnector', () => {
  it('in sviluppo prende l’indirizzo della richiesta, e spento risponde 404', () => {
    expect(currentConnector(new URL('http://localhost:4321/pannello/mcp'))).toBeUndefined()
    stubConnectorEnv()
    expect(currentConnector(new URL('http://localhost:4321/x'))?.resource).toBe('http://localhost:4321/pannello/mcp')
    expect(inactiveConnector().status).toBe(404)
  })
})

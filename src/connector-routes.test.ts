import type { APIContext } from 'astro'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CALLBACK, CLIENT, codeRequest, connector, stubConnectorEnv, VERIFIER } from '../test/connector.ts'
import { createCode, redeemCode, type TokenSet } from './connector-grant.ts'
import { ALL } from './connector-mcp.ts'
import { GET } from './connector-metadata.ts'
import { POST } from './connector-token.ts'

const ORIGIN = 'https://site.example'
const active = connector()

function context(path: string, init: RequestInit = {}, clientAddress = '203.0.113.7'): APIContext {
  const url = new URL(path, ORIGIN)
  return { url, request: new Request(url, init), clientAddress } as unknown as APIContext
}

const answer = async (route: typeof GET, ctx: APIContext) => (await route(ctx)) as Response

beforeEach(() => {
  stubConnectorEnv()
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('senza il segreto del connettore', () => {
  it('ogni rotta risponde 404', async () => {
    vi.stubEnv('PANEL_CONNECTOR_SECRET', '')
    for (const route of [GET, POST, ALL]) expect((await answer(route, context('/x'))).status).toBe(404)
  })
})

describe('i metadati', () => {
  it('descrivono la risorsa e il server, con e senza il percorso in coda', async () => {
    for (const tail of ['', '/pannello/mcp']) {
      const resource = await answer(GET, context(`/.well-known/oauth-protected-resource${tail}`))
      expect(await resource.json()).toMatchObject({ resource: active.resource, authorization_servers: [ORIGIN] })
      const server = await answer(GET, context(`/.well-known/oauth-authorization-server${tail}`))
      expect(await server.json()).toMatchObject({
        issuer: ORIGIN,
        authorization_endpoint: active.authorizeUrl,
        token_endpoint: active.tokenUrl,
        code_challenge_methods_supported: ['S256'],
        token_endpoint_auth_methods_supported: ['none'],
        client_id_metadata_document_supported: true,
      })
    }
  })
})

describe('/token', () => {
  const send = async (fields: Record<string, string>) => {
    const response = await answer(
      POST,
      context('/pannello/token', { method: 'POST', body: new URLSearchParams(fields) }),
    )
    return { response, body: await response.json() }
  }
  const exchange = () => ({
    grant_type: 'authorization_code',
    client_id: CLIENT,
    code: createCode(active, codeRequest),
    redirect_uri: CALLBACK,
    code_verifier: VERIFIER,
    resource: active.resource,
  })

  it('scambia il codice, poi il token di rinnovo, senza lasciarli in cache', async () => {
    const { response, body } = await send(exchange())
    expect([response.status, response.headers.get('cache-control')]).toEqual([200, 'no-store'])
    const renewed = await send({ grant_type: 'refresh_token', client_id: CLIENT, refresh_token: body.refresh_token })
    expect(renewed.body).toMatchObject({ token_type: 'Bearer', expires_in: 3600 })
  })

  it.each([
    [{ grant_type: '' }, 'invalid_request'],
    [{ client_id: '' }, 'invalid_request'],
    [{ code: '' }, 'invalid_request'],
    [{ code_verifier: '' }, 'invalid_request'],
    [{ redirect_uri: '' }, 'invalid_request'],
    [{ grant_type: 'refresh_token' }, 'invalid_request'],
    [{ grant_type: 'refresh_token', refresh_token: 'a.b' }, 'invalid_grant'],
    [{ code: 'a.b' }, 'invalid_grant'],
    [{ grant_type: 'client_credentials' }, 'unsupported_grant_type'],
    [{ resource: 'https://other.example/pannello/mcp' }, 'invalid_target'],
  ])('con %o risponde 400 %s', async (change, error) => {
    const { response, body } = await send({ ...exchange(), ...change })
    expect([response.status, body]).toEqual([400, { error }])
  })

  it('un corpo che non è un modulo è una richiesta sbagliata', async () => {
    const init = { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } }
    const response = await answer(POST, context('/pannello/token', init))
    expect([response.status, await response.json()]).toEqual([400, { error: 'invalid_request' }])
  })
})

describe('/mcp', () => {
  const tokens = () =>
    redeemCode(active, {
      code: createCode(active, codeRequest),
      client: CLIENT,
      redirect: CALLBACK,
      verifier: VERIFIER,
    }) as TokenSet
  const post = (method: string, headers: Record<string, string> = {}, clientAddress?: string) =>
    context(
      '/pannello/mcp',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: {} }),
      },
      clientAddress,
    )

  it('senza un token valido risponde 401 e dice dove sono i metadati', async () => {
    const missing = await answer(ALL, post('tools/list'))
    expect(missing.status).toBe(401)
    expect(missing.headers.get('www-authenticate')).toBe(`Bearer resource_metadata="${active.metadataUrl}"`)
    const refused = await answer(ALL, post('tools/list', { authorization: `Bearer ${tokens().refresh_token}` }))
    expect(refused.status).toBe(401)
    expect(refused.headers.get('www-authenticate')).toContain('error="invalid_token"')
  })

  it('con un token valido elenca gli strumenti', async () => {
    const response = await answer(ALL, post('tools/list', { authorization: `Bearer ${tokens().access_token}` }))
    expect(response.status).toBe(200)
    expect(await response.text()).toContain('"list_content"')
  })

  it('in sviluppo una richiesta da loopback non ha bisogno del token', async () => {
    const local = await answer(ALL, post('tools/list', { host: 'localhost:4321' }, '127.0.0.1'))
    expect(local.status).toBe(200)
    expect((await answer(ALL, post('tools/list', { host: 'localhost:4321' }, '192.168.1.20'))).status).toBe(401)
  })

  it('ammette l’Origin del sito e di Claude, e nessun altro', async () => {
    const authorization = `Bearer ${tokens().access_token}`
    for (const [origin, status] of [
      [ORIGIN, 200],
      ['https://claude.ai', 200],
      ['https://evil.example', 403],
      ['null', 403],
    ] as const) {
      expect((await answer(ALL, post('tools/list', { authorization, origin }))).status).toBe(status)
    }
  })

  it('una richiesta che non è MCP resta nel log senza un errore del server', async () => {
    const init = { method: 'POST', body: 'x', headers: { authorization: `Bearer ${tokens().access_token}` } }
    expect((await answer(ALL, context('/pannello/mcp', init))).status).toBe(415)
    expect(console.warn).toHaveBeenCalled()
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CALLBACK, CLIENT, stubClientDocument } from '../test/connector.ts'
import { acceptsReturn, readClient } from './connector-client.ts'

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('readClient', () => {
  it('legge il documento senza seguire redirect e con un limite di tempo', async () => {
    const fetched = stubClientDocument()
    expect(await readClient(CLIENT)).toEqual({ id: CLIENT, redirects: [CALLBACK] })
    expect(fetched).toHaveBeenCalledWith(
      CLIENT,
      expect.objectContaining({ redirect: 'error', signal: expect.any(AbortSignal) }),
    )
  })

  it.each([
    null,
    '',
    'https://evil.example/oauth/client',
    'https://claude.ai.evil.example/oauth/client',
    'https://claude.ai@evil.example/oauth/client',
    'http://claude.ai/oauth/client',
    'https://claude.ai/other',
    'https://claude.ai/oauth/../share/page',
    'https://claude.ai/oauth/%2e%2e/share/page',
    'https://claude.ai/oauth/client?next=1',
    'https://claude.ai/oauth/client#part',
  ])('non chiede niente per %s', async (id) => {
    const fetched = stubClientDocument()
    expect(await readClient(id)).toBeUndefined()
    expect(fetched).not.toHaveBeenCalled()
  })

  it.each([
    ['di un altro client', { client_id: 'https://claude.ai/oauth/other', redirect_uris: [CALLBACK] }],
    ['senza i ritorni', { client_id: CLIENT }],
    ['vuoto', null],
    ['troppo grande', { client_id: CLIENT, redirect_uris: [CALLBACK], padding: 'x'.repeat(20_000) }],
  ])('rifiuta un documento %s', async (_name, document) => {
    stubClientDocument(document)
    expect(await readClient(CLIENT)).toBeUndefined()
    expect(console.error).toHaveBeenCalled()
  })

  it('rifiuta una risposta di errore, una rete che non risponde e un corpo vuoto', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(new Response('gone', { status: 404 }))
        .mockRejectedValueOnce(new Error('timeout'))
        .mockResolvedValueOnce(new Response(null)),
    )
    for (let attempt = 0; attempt < 3; attempt += 1) expect(await readClient(CLIENT)).toBeUndefined()
  })

  it('tiene soltanto i ritorni https e di loopback', async () => {
    const redirects = [CALLBACK, 'http://localhost/callback', 'http://site.example/x', 'javascript:alert(1)', 'x', 7]
    stubClientDocument({ client_id: CLIENT, redirect_uris: redirects })
    expect((await readClient(CLIENT))?.redirects).toEqual([CALLBACK, 'http://localhost/callback'])
  })
})

describe('acceptsReturn', () => {
  const client = { id: CLIENT, redirects: [CALLBACK, 'http://localhost/callback', 'http://127.0.0.1/callback'] }

  it.each([CALLBACK, 'http://localhost/callback', 'http://localhost:3118/callback', 'http://127.0.0.1:50000/callback'])(
    'ammette %s',
    (value) => {
      expect(acceptsReturn(client, value)).toBe(true)
    },
  )

  it.each([
    null,
    '',
    `${CALLBACK}/`,
    `${CALLBACK}?next=1`,
    'https://claude.ai:8443/api/mcp/auth_callback',
    'https://evil.example/api/mcp/auth_callback',
    'http://localhost:3118/other',
    'http://localhost:3118/callback?x=1',
    'http://user@localhost:3118/callback',
    'https://localhost:3118/callback',
    'http://[::1]:3118/callback',
    'http://localhost.evil.example/callback',
  ])('rifiuta %s', (value) => {
    expect(acceptsReturn(client, value)).toBe(false)
  })

  it('senza un loopback nel documento non ne ammette nessuno', () => {
    expect(acceptsReturn({ id: CLIENT, redirects: [CALLBACK] }, 'http://localhost:3118/callback')).toBe(false)
  })
})

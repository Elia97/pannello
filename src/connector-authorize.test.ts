import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CALLBACK, CLIENT, codeRequest, connector, EDITOR, stubClientDocument, VERIFIER } from '../test/connector.ts'
import { authorize, readDecision } from './connector-authorize.ts'
import { redeemCode } from './connector-grant.ts'

const active = connector()
const request = (change: Record<string, string | undefined> = {}) => {
  const params = {
    response_type: 'code',
    client_id: CLIENT,
    redirect_uri: CALLBACK,
    code_challenge: codeRequest.challenge,
    code_challenge_method: 'S256',
    state: 'state & more',
    resource: active.resource,
    ...change,
  }
  return new URLSearchParams(
    Object.entries(params).filter((entry): entry is [string, string] => entry[1] !== undefined),
  )
}

async function returned(params: URLSearchParams, decision: 'allow' | 'deny' | undefined) {
  const outcome = await authorize(active, EDITOR, params, decision)
  if (outcome.kind !== 'return') throw new Error(outcome.kind)
  return { ...outcome, url: new URL(outcome.href) }
}

beforeEach(() => {
  stubClientDocument({ client_id: CLIENT, redirect_uris: [CALLBACK, 'http://localhost/callback'] })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('authorize', () => {
  it('chiede il consenso con chi lo chiede e dove torna', async () => {
    expect(await authorize(active, EDITOR, request(), undefined)).toEqual({
      kind: 'consent',
      clientHost: 'claude.ai',
      returnHost: 'claude.ai',
      local: false,
    })
    const local = await authorize(
      active,
      EDITOR,
      request({ redirect_uri: 'http://localhost:3118/callback' }),
      undefined,
    )
    expect(local).toMatchObject({ returnHost: 'localhost:3118', local: true })
  })

  it('con il consenso torna con un codice che si scambia, lo state e chi lo emette', async () => {
    const { url, granted } = await returned(request(), 'allow')
    expect(granted).toBe(true)
    expect(url.origin + url.pathname).toBe(CALLBACK)
    expect(url.searchParams.get('state')).toBe('state & more')
    expect(url.searchParams.get('iss')).toBe(active.issuer)
    const code = url.searchParams.get('code') ?? ''
    expect(redeemCode(active, { code, client: CLIENT, redirect: CALLBACK, verifier: VERIFIER })).toBeDefined()
  })

  it('senza consenso torna con access_denied, e senza state non lo inventa', async () => {
    const { url, granted } = await returned(request({ state: undefined }), 'deny')
    expect(granted).toBe(false)
    expect(Object.fromEntries(url.searchParams)).toEqual({ error: 'access_denied', iss: active.issuer })
  })

  it.each([
    [{ response_type: 'token' }, 'unsupported_response_type'],
    [{ code_challenge: undefined }, 'invalid_request'],
    [{ code_challenge: 'short' }, 'invalid_request'],
    [{ code_challenge_method: 'plain' }, 'invalid_request'],
    [{ resource: 'https://other.example/pannello/mcp' }, 'invalid_target'],
  ])('con %o torna con %s, anche a consenso dato', async (change, error) => {
    const { url } = await returned(request(change), 'allow')
    expect(url.searchParams.get('error')).toBe(error)
    expect(url.searchParams.has('code')).toBe(false)
  })

  it('senza resource vale la sola risorsa che c’è', async () => {
    expect(await authorize(active, EDITOR, request({ resource: undefined }), undefined)).toMatchObject({
      kind: 'consent',
    })
  })

  it.each([
    [{ client_id: 'https://evil.example/oauth/x' }],
    [{ client_id: undefined }],
    [{ redirect_uri: 'https://evil.example/callback' }],
    [{ redirect_uri: undefined }],
  ])('con %o si ferma senza tornare da nessuna parte', async (change) => {
    expect(await authorize(active, EDITOR, request(change), 'allow')).toEqual({ kind: 'refused' })
  })
})

describe('readDecision', () => {
  it('riconosce soltanto le due risposte del modulo', () => {
    expect([readDecision('allow'), readDecision('deny')]).toEqual(['allow', 'deny'])
    expect([readDecision(null), readDecision('yes'), readDecision(undefined)]).toEqual([
      undefined,
      undefined,
      undefined,
    ])
  })
})

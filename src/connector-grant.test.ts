import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CALLBACK, CLIENT, codeRequest, connector, EDITOR, VERIFIER } from '../test/connector.ts'
import {
  ACCESS_TTL_SECONDS,
  CODE_TTL_SECONDS,
  CONNECTION_TTL_SECONDS,
  createCode,
  readBearer,
  redeemCode,
  renew,
  type TokenSet,
} from './connector-grant.ts'

const active = connector()
const exchange = (code: string) => ({ code, client: CLIENT, redirect: CALLBACK, verifier: VERIFIER })
const connect = () => redeemCode(active, exchange(createCode(active, codeRequest))) as TokenSet

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-28T10:00:00Z') })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('il codice', () => {
  it('dà un token d’accesso di un’ora e uno di rinnovo', () => {
    const tokens = connect()
    expect(tokens).toMatchObject({ token_type: 'Bearer', expires_in: ACCESS_TTL_SECONDS })
    expect(readBearer(active, tokens.access_token)).toBe(EDITOR)
  })

  it('vale un minuto', () => {
    const code = createCode(active, codeRequest)
    vi.advanceTimersByTime((CODE_TTL_SECONDS - 1) * 1000)
    expect(redeemCode(active, exchange(code))).toBeDefined()
    vi.advanceTimersByTime(1000)
    expect(redeemCode(active, exchange(code))).toBeUndefined()
  })

  it.each([
    ['un altro verificatore', { verifier: `${VERIFIER}x` }],
    ['un altro client', { client: 'https://claude.ai/oauth/other' }],
    ['un altro ritorno', { redirect: 'http://localhost:1/callback' }],
  ])('non vale con %s', (_name, change) => {
    expect(redeemCode(active, { ...exchange(createCode(active, codeRequest)), ...change })).toBeUndefined()
  })
})

describe('il rinnovo', () => {
  it('dà un token diverso, e non sposta la fine dei 90 giorni', () => {
    let tokens = connect()
    const day = 24 * 60 * 60 * 1000
    for (let passed = 0; passed < 89; passed += 1) {
      vi.advanceTimersByTime(day)
      const next = renew(active, tokens.refresh_token, CLIENT) as TokenSet
      expect(next.refresh_token).not.toBe(tokens.refresh_token)
      tokens = next
    }
    vi.advanceTimersByTime(day - 60_000)
    const last = renew(active, tokens.refresh_token, CLIENT) as TokenSet
    expect(last.expires_in).toBe(60)
    vi.advanceTimersByTime(60_000)
    expect(renew(active, last.refresh_token, CLIENT)).toBeUndefined()
    expect(readBearer(active, last.access_token)).toBeUndefined()
    expect(CONNECTION_TTL_SECONDS * 1000).toBe(90 * day)
  })

  it('non vale per un altro client', () => {
    expect(renew(active, connect().refresh_token, 'https://claude.ai/oauth/other')).toBeUndefined()
  })
})

describe('ogni token', () => {
  it('ha il suo scopo, e non si usa al posto di un altro', () => {
    const code = createCode(active, codeRequest)
    const tokens = connect()
    for (const token of [code, tokens.refresh_token, undefined, 'a.b'])
      expect(readBearer(active, token)).toBeUndefined()
    expect(renew(active, tokens.access_token, CLIENT)).toBeUndefined()
    expect(redeemCode(active, exchange(tokens.refresh_token))).toBeUndefined()
  })

  it.each([
    ['l’indirizzo esce dagli ammessi', connector({ PANEL_ALLOWED_EMAILS: 'other@example.com' })],
    ['cambia il segreto del connettore', connector({ PANEL_CONNECTOR_SECRET: 'x'.repeat(32) })],
    ['il connettore è di un altro sito', connector({}, 'https://other.example')],
  ])('smette di valere se %s', (_name, changed) => {
    const tokens = connect()
    expect(readBearer(changed, tokens.access_token)).toBeUndefined()
    expect(renew(changed, tokens.refresh_token, CLIENT)).toBeUndefined()
    expect(redeemCode(changed, exchange(createCode(active, codeRequest)))).toBeUndefined()
  })
})

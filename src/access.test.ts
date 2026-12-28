import { createHmac } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { cookieJar } from '../test/cookie-jar.ts'
import {
  type AccessConfig,
  accessLink,
  connectFields,
  connectQuery,
  connectRequest,
  createLinkToken,
  endSession,
  LINK_TTL_SECONDS,
  loginPath,
  readAccessConfig,
  readSession,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  startSession,
  verifyLinkToken,
} from './access.ts'

const SECRET = 'a-secret-that-is-at-least-32-chars-long'
const ENV = {
  PANEL_SESSION_SECRET: SECRET,
  PANEL_ALLOWED_EMAILS: ' Editor@Example.com, other@example.com ,',
  PANEL_EMAIL_FROM: 'panel@example.com',
}
const config = readAccessConfig(ENV) as AccessConfig

function sign(payload: string): string {
  const body = Buffer.from(payload).toString('base64url')
  return `${body}.${createHmac('sha256', SECRET).update(body).digest('base64url')}`
}

afterEach(() => {
  vi.useRealTimers()
})

describe('readAccessConfig', () => {
  it('legge segreto, indirizzi ammessi normalizzati, mittente e chiave di Brevo', () => {
    expect(config.allowed).toEqual(new Set(['editor@example.com', 'other@example.com']))
    expect(config.from).toBe('panel@example.com')
    expect(config.brevoKey).toBeUndefined()
    expect(readAccessConfig({ ...ENV, BREVO_API_KEY: 'key' })?.brevoKey).toBe('key')
  })

  it('senza una configurazione completa e un segreto lungo non attiva l’accesso', () => {
    expect(readAccessConfig({ ...ENV, PANEL_SESSION_SECRET: 'short' })).toBeUndefined()
    expect(readAccessConfig({ ...ENV, PANEL_ALLOWED_EMAILS: ' , ' })).toBeUndefined()
    expect(readAccessConfig({ ...ENV, PANEL_EMAIL_FROM: '' })).toBeUndefined()
    expect(readAccessConfig({})).toBeUndefined()
    expect(readAccessConfig()).toBeUndefined()
  })
})

describe('il link d’accesso', () => {
  it('vale per l’indirizzo ammesso finché non scade, e si può riaprire', () => {
    vi.useFakeTimers({ now: new Date('2026-12-19T10:00:00Z') })
    const token = createLinkToken(config, 'editor@example.com')
    expect(verifyLinkToken(config, token)).toBe('editor@example.com')
    vi.advanceTimersByTime((LINK_TTL_SECONDS - 1) * 1000)
    expect(verifyLinkToken(config, token)).toBe('editor@example.com')
    vi.advanceTimersByTime(1000)
    expect(verifyLinkToken(config, token)).toBeUndefined()
  })

  it('rifiuta un token alterato, firmato con un altro segreto o malformato', () => {
    const token = createLinkToken(config, 'editor@example.com')
    const [body, mac] = token.split('.') as [string, string]
    const forged = Buffer.from(JSON.stringify({ purpose: 'link', email: 'x@example.com', exp: 9e9 })).toString(
      'base64url',
    )
    const other = readAccessConfig({ ...ENV, PANEL_SESSION_SECRET: `${SECRET}-rotated` }) as AccessConfig
    expect(verifyLinkToken(config, `${forged}.${mac}`)).toBeUndefined()
    expect(verifyLinkToken(other, token)).toBeUndefined()
    expect(verifyLinkToken(config, `${body}.${mac.slice(2)}`)).toBeUndefined()
    expect(verifyLinkToken(config, `${token}.extra`)).toBeUndefined()
    expect(verifyLinkToken(config, body)).toBeUndefined()
    expect(verifyLinkToken(config, undefined)).toBeUndefined()
  })

  it('rifiuta un corpo firmato che non è un payload valido', () => {
    expect(verifyLinkToken(config, sign('not json'))).toBeUndefined()
    expect(verifyLinkToken(config, sign('{"purpose":"link","email":1,"exp":9e9}'))).toBeUndefined()
    expect(verifyLinkToken(config, sign('{"purpose":"link","email":"editor@example.com"}'))).toBeUndefined()
    expect(verifyLinkToken(config, sign('{"purpose":"link","email":"editor@example.com","exp":9e9}'))).toBe(
      'editor@example.com',
    )
  })

  it('non vale per un indirizzo tolto dagli ammessi', () => {
    const token = createLinkToken(config, 'editor@example.com')
    const narrowed = readAccessConfig({ ...ENV, PANEL_ALLOWED_EMAILS: 'other@example.com' }) as AccessConfig
    expect(verifyLinkToken(narrowed, token)).toBeUndefined()
  })

  it('porta alla pagina d’accesso, sul sito dato', () => {
    expect(loginPath('/pannello')).toBe('/pannello/accesso')
    expect(loginPath('/admin/')).toBe('/admin/accesso')
    expect(accessLink('https://site.example', '/pannello', 'a.b')).toBe(
      'https://site.example/pannello/accesso?link=a.b',
    )
  })
})

describe('il link di chi collega Claude', () => {
  it('riporta la richiesta di chi stava collegando Claude, e solo come parametri', () => {
    const request = 'client_id=https%3A%2F%2Fclaude.ai%2Foauth%2Fx&state=a+b'
    const { searchParams } = new URL(accessLink('https://site.example', '/pannello', 'a.b', request))
    expect(searchParams.get('link')).toBe('a.b')
    expect(connectRequest(searchParams)).toBe(request)
    expect(connectRequest(new URLSearchParams(connectQuery(request)))).toBe(request)
    expect(connectQuery(undefined)).toBe('')
    expect(connectRequest(new URLSearchParams())).toBeUndefined()
    expect(connectRequest(new URLSearchParams({ autorizza: 'x'.repeat(5_000) }))).toBeUndefined()
    expect(connectRequest(new URLSearchParams({ autorizza: '//evil.example' }))).toBeUndefined()
  })

  it('non porta con sé un’Action di Astro né altri parametri', () => {
    const poisoned = 'state=abc&_action=panel.publish&link=a.b&state=other'
    expect(connectFields(new URLSearchParams(poisoned))).toBe('state=abc')
    expect(connectRequest(new URLSearchParams({ autorizza: poisoned }))).toBe('state=abc')
  })
})

describe('la sessione', () => {
  it('nasce in un cookie HttpOnly, Secure e con scadenza, e si legge finché vale', () => {
    vi.useFakeTimers({ now: new Date('2026-12-19T10:00:00Z') })
    const jar = cookieJar()
    startSession(config, jar, 'editor@example.com')
    expect(jar.set).toHaveBeenCalledWith(SESSION_COOKIE, expect.any(String), {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_TTL_SECONDS,
    })
    expect(readSession(config, jar)).toBe('editor@example.com')
    vi.advanceTimersByTime(SESSION_TTL_SECONDS * 1000)
    expect(readSession(config, jar)).toBeUndefined()
  })

  it('non si scambia con il link, e senza configurazione non c’è', () => {
    const link = createLinkToken(config, 'editor@example.com')
    expect(readSession(config, cookieJar({ [SESSION_COOKIE]: link }))).toBeUndefined()
    const jar = cookieJar()
    startSession(config, jar, 'editor@example.com')
    expect(verifyLinkToken(config, jar.get(SESSION_COOKIE)?.value)).toBeUndefined()
    expect(readSession(undefined, jar)).toBeUndefined()
    expect(readSession(config, cookieJar())).toBeUndefined()
  })

  it('l’uscita cancella il cookie', () => {
    const jar = cookieJar()
    startSession(config, jar, 'editor@example.com')
    endSession(jar)
    expect(jar.delete).toHaveBeenCalledWith(SESSION_COOKIE, { path: '/' })
    expect(readSession(config, jar)).toBeUndefined()
  })
})

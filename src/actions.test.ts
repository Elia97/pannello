import { type ActionAPIContext, ActionError } from 'astro:actions'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { cookieJar } from '../test/cookie-jar.ts'
import { createLinkToken, readAccessConfig, SESSION_COOKIE, startSession } from './access.ts'
import { guardFormHandler, panelActions, REQUEST_LINK_MIN_MS } from './actions.ts'
import { PanelError } from './save.ts'

const ACCESS_ENV = {
  PANEL_SESSION_SECRET: 'a-secret-that-is-at-least-32-chars-long',
  PANEL_ALLOWED_EMAILS: 'editor@example.com',
  PANEL_EMAIL_FROM: 'panel@example.com',
}

const context = (host?: string, cookies = cookieJar()) =>
  ({
    request: new Request('http://site.example/', { headers: host ? { host } : {} }),
    url: new URL('https://site.example/pannello/accesso'),
    cookies,
  }) as unknown as ActionAPIContext & { cookies: ReturnType<typeof cookieJar> }

function form(entries: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(entries)) data.set(key, value)
  return data
}

function stubAccessEnv() {
  for (const [key, value] of Object.entries(ACCESS_ENV)) vi.stubEnv(key, value)
  return readAccessConfig(ACCESS_ENV) as NonNullable<ReturnType<typeof readAccessConfig>>
}

type Handler = (data: FormData, context: ActionAPIContext) => Promise<unknown>
const handlerOf = (action: unknown) => (action as { handler: Handler }).handler

async function rejection(run: Promise<unknown>): Promise<ActionError> {
  const error = await run.catch((caught: unknown) => caught)
  expect(error).toBeInstanceOf(ActionError)
  return error as ActionError
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('guardFormHandler', () => {
  it('passa il risultato e l’ActionError com’è', async () => {
    expect(await guardFormHandler('t', async () => 'ok')(new FormData(), context())).toBe('ok')
    const original = new ActionError({ code: 'NOT_FOUND', message: 'missing' })
    const thrown = guardFormHandler('t', async () => {
      throw original
    })
    expect(await rejection(thrown(new FormData(), context()))).toBe(original)
  })

  it('traduce il PanelError nel suo codice', async () => {
    const thrown = guardFormHandler('t', async () => {
      throw new PanelError('CONFLICT', 'stale')
    })
    const error = await rejection(thrown(new FormData(), context()))
    expect([error.code, error.message]).toEqual(['CONFLICT', 'stale'])
  })

  it('registra l’errore imprevisto e al browser manda solo un messaggio generico', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const thrown = guardFormHandler('panel:save', async () => {
      throw new Error('token leaked in message')
    })
    const error = await rejection(thrown(new FormData(), context()))
    expect(error.code).toBe('INTERNAL_SERVER_ERROR')
    expect(error.message).not.toContain('token')
    expect(log).toHaveBeenCalledWith('[panel:save] unhandled error:', expect.any(Error))
  })
})

describe('panelActions', () => {
  it('sono Action che accettano un FormData e rispondono FORBIDDEN fuori dal loopback', async () => {
    expect(panelActions.save).toMatchObject({ accept: 'form' })
    const save = handlerOf(panelActions.save)(new FormData(), context('site.example'))
    expect((await rejection(save)).code).toBe('FORBIDDEN')
    const publish = handlerOf(panelActions.publish)(new FormData(), context('localhost:4321'))
    expect((await rejection(publish)).code).toBe('BAD_REQUEST')
  })

  it('le voci delle collection rispondono solo a chi può modificare', async () => {
    for (const action of [panelActions.saveEntry, panelActions.createEntry, panelActions.removeEntry]) {
      expect(action).toMatchObject({ accept: 'form' })
      expect((await rejection(handlerOf(action)(new FormData(), context('site.example')))).code).toBe('FORBIDDEN')
      expect((await rejection(handlerOf(action)(new FormData(), context('localhost:4321')))).code).toBe('BAD_REQUEST')
    }
  })

  it('l’anteprima risponde solo a chi può modificare, e in locale non c’è', async () => {
    const outside = handlerOf(panelActions.preview)(new FormData(), context('site.example'))
    expect((await rejection(outside)).code).toBe('FORBIDDEN')
    expect(await handlerOf(panelActions.preview)(new FormData(), context('localhost:4321'))).toBeNull()
  })
})

describe('la firma del caricamento', () => {
  it('risponde solo a chi può modificare, e solo con Cloudinary configurato', async () => {
    const sign = handlerOf(panelActions.signUpload)
    expect((await rejection(sign(new FormData(), context('site.example')))).code).toBe('FORBIDDEN')
    const inactive = await rejection(sign(new FormData(), context('localhost:4321')))
    expect([inactive.code, inactive.message]).toEqual(['FORBIDDEN', expect.stringContaining('non è configurato')])
    vi.stubEnv('CLOUDINARY_URL', 'cloudinary://123:secret@demo')
    expect(await sign(new FormData(), context('localhost:4321'))).toMatchObject({
      url: 'https://api.cloudinary.com/v1_1/demo/image/upload',
      fields: { api_key: '123', signature: expect.stringMatching(/^[0-9a-f]{40}$/) },
    })
  })
})

async function request(data: FormData) {
  let settled = false
  const pending = handlerOf(panelActions.requestLink)(data, context()).finally(() => {
    settled = true
  })
  await vi.advanceTimersByTimeAsync(REQUEST_LINK_MIN_MS - 1)
  expect(settled).toBe(false)
  await vi.advanceTimersByTimeAsync(1)
  return pending
}

describe('l’accesso', () => {
  it('senza configurazione d’accesso le Action d’accesso rispondono FORBIDDEN', async () => {
    const request = handlerOf(panelActions.requestLink)(form({ email: 'editor@example.com' }), context())
    expect((await rejection(request)).code).toBe('FORBIDDEN')
    const signIn = handlerOf(panelActions.signIn)(form({ link: 'a.b' }), context())
    expect((await rejection(signIn)).code).toBe('FORBIDDEN')
  })

  it('la richiesta del link dà la stessa risposta, nello stesso tempo minimo, per un indirizzo ammesso e per uno no', async () => {
    stubAccessEnv()
    vi.useFakeTimers()
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)
    const allowed = await request(form({ email: ' Editor@Example.com ' }))
    const unknown = await request(form({ email: 'stranger@example.com' }))
    const empty = await request(new FormData())
    vi.useRealTimers()
    expect(allowed).toEqual(unknown)
    expect(empty).toEqual(unknown)
    expect(info).toHaveBeenCalledTimes(1)
    expect(info).toHaveBeenCalledWith(
      expect.stringContaining('editor@example.com: https://site.example/pannello/accesso?link='),
    )
  })

  it('il link valido apre la sessione, quello scaduto o falso no', async () => {
    const config = stubAccessEnv()
    const ctx = context('site.example')
    const signIn = handlerOf(panelActions.signIn)
    const forged = await rejection(signIn(form({ link: 'forged.token' }), ctx))
    expect([forged.code, forged.message]).toEqual(['UNAUTHORIZED', expect.stringContaining('scaduto')])
    expect(ctx.cookies.set).not.toHaveBeenCalled()
    const token = createLinkToken(config, 'editor@example.com')
    expect(await signIn(form({ link: token }), ctx)).toEqual({ email: 'editor@example.com' })
    expect(ctx.cookies.get(SESSION_COOKIE)).toBeDefined()
  })

  it('con la sessione le Action del pannello rispondono anche da fuori, e l’uscita la chiude', async () => {
    const config = stubAccessEnv()
    const ctx = context('site.example')
    startSession(config, ctx.cookies, 'editor@example.com', '/pannello')
    const publish = await rejection(handlerOf(panelActions.publish)(new FormData(), ctx))
    expect([publish.code, publish.message]).toEqual(['BAD_REQUEST', 'In locale non si pubblica.'])
    vi.stubEnv('PANEL_GITHUB_APP_ID', '1')
    vi.stubEnv('PANEL_GITHUB_INSTALLATION_ID', '2')
    vi.stubEnv('PANEL_GITHUB_PRIVATE_KEY', 'key')
    vi.stubEnv('PANEL_GITHUB_REPO', 'owner/site')
    const save = handlerOf(panelActions.save)(new FormData(), ctx)
    expect((await rejection(save)).code).toBe('BAD_REQUEST')
    expect(await handlerOf(panelActions.signOut)(new FormData(), ctx)).toEqual({ signedOut: true })
    expect(ctx.cookies.delete).toHaveBeenCalledWith(SESSION_COOKIE, { path: '/pannello' })
    const after = handlerOf(panelActions.save)(new FormData(), ctx)
    expect((await rejection(after)).code).toBe('FORBIDDEN')
  })
})

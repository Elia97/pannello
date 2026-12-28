import { type ActionAPIContext, ActionError } from 'astro:actions'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { form, handlerOf, rejection, stubAccessEnv } from '../test/actions.ts'
import { cookieJar } from '../test/cookie-jar.ts'
import { createLinkToken, SESSION_COOKIE, startSession } from './access.ts'
import { guardFormHandler, panelActions, REQUEST_LINK_MIN_MS } from './actions.ts'
import { PanelError } from './save.ts'

const context = (host?: string, cookies = cookieJar(), clientAddress = '127.0.0.1') =>
  ({
    request: new Request('http://site.example/', { headers: host ? { host } : {} }),
    url: new URL('https://site.example/pannello/accesso'),
    cookies,
    clientAddress,
  }) as unknown as ActionAPIContext & { cookies: ReturnType<typeof cookieJar> }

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

  it('dalla rete, in sviluppo, rispondono FORBIDDEN anche a chi manda Host: localhost', async () => {
    const spoofed = context('localhost:4321', cookieJar(), '192.168.1.20')
    for (const action of [panelActions.save, panelActions.publish, panelActions.signUpload]) {
      expect((await rejection(handlerOf(action)(new FormData(), spoofed))).code).toBe('FORBIDDEN')
    }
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
      fields: {
        api_key: '123',
        allowed_formats: expect.stringContaining('jpg'),
        signature: expect.stringMatching(/^[0-9a-f]{40}$/),
      },
    })
    expect(await sign(form({ kind: 'pdf' }), context('localhost:4321'))).toMatchObject({
      fields: { allowed_formats: 'pdf' },
    })
    expect(await sign(form({ kind: 'video' }), context('localhost:4321'))).toMatchObject({
      url: 'https://api.cloudinary.com/v1_1/demo/video/upload',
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
    vi.useRealTimers()
    expect(allowed).toEqual(unknown)
    expect(info).toHaveBeenCalledTimes(1)
    expect(info).toHaveBeenCalledWith(
      expect.stringContaining('editor@example.com: https://site.example/pannello/accesso?link='),
    )
  })

  it('il link di chi stava collegando Claude riporta alla sua richiesta', async () => {
    stubAccessEnv()
    vi.useFakeTimers()
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)
    const ctx = context()
    ctx.url.searchParams.set('autorizza', 'state=abc')
    const sent = handlerOf(panelActions.requestLink)(form({ email: 'editor@example.com' }), ctx)
    await vi.advanceTimersByTimeAsync(REQUEST_LINK_MIN_MS)
    await sent
    vi.useRealTimers()
    expect(info).toHaveBeenCalledWith(expect.stringMatching(/accesso\?link=[^&]+&autorizza=state%3Dabc$/))
  })

  it('un indirizzo scritto male torna subito, con lo stesso errore per tutti', async () => {
    stubAccessEnv()
    for (const email of ['', 'editor', 'editor@example', 'a b@example.com']) {
      const error = await rejection(handlerOf(panelActions.requestLink)(form({ email }), context()))
      expect([error.code, error.message]).toEqual(['BAD_REQUEST', expect.stringContaining('indirizzo email')])
    }
  })
})

describe('la sessione', () => {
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
    startSession(config, ctx.cookies, 'editor@example.com')
    const publish = await rejection(handlerOf(panelActions.publish)(new FormData(), ctx))
    expect([publish.code, publish.message]).toEqual(['BAD_REQUEST', 'In locale non si pubblica.'])
    vi.stubEnv('PANEL_GITHUB_APP_ID', '1')
    vi.stubEnv('PANEL_GITHUB_INSTALLATION_ID', '2')
    vi.stubEnv('PANEL_GITHUB_PRIVATE_KEY', 'key')
    vi.stubEnv('PANEL_GITHUB_REPO', 'owner/site')
    const save = handlerOf(panelActions.save)(new FormData(), ctx)
    expect((await rejection(save)).code).toBe('BAD_REQUEST')
    expect(await handlerOf(panelActions.signOut)(new FormData(), ctx)).toEqual({ signedOut: true })
    expect(ctx.cookies.delete).toHaveBeenCalledWith(SESSION_COOKIE, { path: '/' })
    const after = handlerOf(panelActions.save)(new FormData(), ctx)
    expect((await rejection(after)).code).toBe('FORBIDDEN')
  })
})

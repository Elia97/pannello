import { afterEach, describe, expect, it, vi } from 'vitest'

import { type AccessConfig, readAccessConfig } from './access.ts'
import { sendAccessLink } from './mail.ts'
import { panelTheme } from './theme.ts'

const config = readAccessConfig({
  PANEL_SESSION_SECRET: 'a-secret-that-is-at-least-32-chars-long',
  PANEL_ALLOWED_EMAILS: 'editor@example.com',
  PANEL_EMAIL_FROM: 'panel@example.com',
  BREVO_API_KEY: 'brevo-key',
}) as AccessConfig
const theme = panelTheme({ accent: '#9a3412', name: 'Rossi & Sons' })
const LINK = 'https://site.example/pannello/accesso?link=a.b&x="1"'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('sendAccessLink', () => {
  it('manda il link con Brevo, con l’indirizzo scritto al sicuro nell’HTML', async () => {
    const fetch = vi.fn(async () => new Response('{}', { status: 201 }))
    vi.stubGlobal('fetch', fetch)
    await sendAccessLink(config, 'editor@example.com', LINK, { dev: false, theme })
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.brevo.com/v3/smtp/email')
    expect(init.headers).toMatchObject({ 'api-key': 'brevo-key' })
    const body = JSON.parse(init.body as string)
    expect(body.to).toEqual([{ email: 'editor@example.com' }])
    expect(body.sender.email).toBe('panel@example.com')
    expect(body.htmlContent).toContain('href="https://site.example/pannello/accesso?link=a.b&amp;x=&quot;1&quot;"')
    expect(body.htmlContent).toContain('dei contenuti di Rossi &amp; Sons premi qui sotto. Il link vale 15 minuti.')
    expect(body.htmlContent).toContain('background:#9a3412;color:#ffffff')
  })

  it('senza il nome del sito il testo non lo nomina', async () => {
    const fetch = vi.fn(async () => new Response('{}', { status: 201 }))
    vi.stubGlobal('fetch', fetch)
    await sendAccessLink(config, 'editor@example.com', LINK, { dev: false, theme: panelTheme({}) })
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(JSON.parse(init.body as string).htmlContent).toContain('nel pannello dei contenuti premi qui sotto')
  })

  it('registra il rifiuto di Brevo e l’errore di rete senza lanciarli', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('bad sender', { status: 400 })),
    )
    await sendAccessLink(config, 'editor@example.com', LINK, { dev: false, theme })
    expect(log).toHaveBeenCalledWith('[panel:access] Brevo 400: bad sender')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline')
      }),
    )
    await sendAccessLink(config, 'editor@example.com', LINK, { dev: false, theme })
    expect(log).toHaveBeenCalledWith('[panel:access] Brevo request failed:', expect.any(Error))
  })

  it('senza chiave scrive il link nel log in sviluppo, e in produzione solo l’errore', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const keyless = { ...config, brevoKey: undefined }
    await sendAccessLink(keyless, 'editor@example.com', LINK, { dev: true, theme })
    expect(info).toHaveBeenCalledWith(expect.stringContaining(LINK))
    await sendAccessLink(keyless, 'editor@example.com', LINK, { dev: false, theme })
    expect(error).toHaveBeenCalledWith('[panel:access] BREVO_API_KEY unset: no access link sent')
    expect(error.mock.calls.flat().join(' ')).not.toContain(LINK)
    expect(fetch).not.toHaveBeenCalled()
  })
})

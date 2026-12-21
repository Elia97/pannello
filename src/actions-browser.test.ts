import type { ActionAPIContext } from 'astro:actions'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { form, handlerOf, rejection, stubAccessEnv } from '../test/actions.ts'
import { browserCookies } from '../test/cookie-jar.ts'
import { createLinkToken } from './access.ts'
import { panelActions } from './actions.ts'

function fromBrowser(browser: ReturnType<typeof browserCookies>, path: string) {
  const url = new URL(path, 'https://site.example')
  return {
    request: new Request(url, { method: 'POST', headers: { host: url.host } }),
    url,
    cookies: browser.at(url.pathname),
  } as unknown as ActionAPIContext
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('le Action chiamate dal browser', () => {
  it('la sessione aperta dalla pagina d’accesso arriva alle Action che il browser chiama su /_actions/', async () => {
    const config = stubAccessEnv()
    vi.stubEnv('CLOUDINARY_URL', 'cloudinary://123:secret@demo')
    const browser = browserCookies()
    const token = createLinkToken(config, 'editor@example.com')
    await handlerOf(panelActions.signIn)(form({ link: token }), fromBrowser(browser, '/pannello/accesso'))
    const preview = handlerOf(panelActions.preview)
    const sign = handlerOf(panelActions.signUpload)
    expect(await preview(new FormData(), fromBrowser(browser, '/_actions/panel.preview'))).toBeNull()
    expect(await sign(new FormData(), fromBrowser(browser, '/_actions/panel.signUpload'))).toMatchObject({
      url: 'https://api.cloudinary.com/v1_1/demo/image/upload',
    })
    await handlerOf(panelActions.signOut)(new FormData(), fromBrowser(browser, '/pannello'))
    const after = preview(new FormData(), fromBrowser(browser, '/_actions/panel.preview'))
    expect((await rejection(after)).code).toBe('FORBIDDEN')
    expect((await rejection(sign(new FormData(), fromBrowser(browser, '/_actions/panel.signUpload')))).code).toBe(
      'FORBIDDEN',
    )
  })
})

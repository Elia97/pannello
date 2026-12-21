import type { ActionAPIContext } from 'astro:actions'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { form, handlerOf, stubAccessEnv } from '../test/actions.ts'
import { LINK_TTL_SECONDS } from './access.ts'
import { panelActions, REQUEST_LINK_MIN_MS } from './actions.ts'
import { MAX_LINKS } from './link-limit.ts'

const ACCESS_URL = new URL('https://site.example/pannello/accesso')

async function requestLink(email: string): Promise<unknown> {
  const pending = handlerOf(panelActions.requestLink)(form({ email }), { url: ACCESS_URL } as ActionAPIContext)
  await vi.advanceTimersByTimeAsync(REQUEST_LINK_MIN_MS)
  return pending
}

beforeEach(() => {
  stubAccessEnv()
  vi.stubEnv('PANEL_ALLOWED_EMAILS', 'editor@example.com,other@example.com')
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

it('oltre il limite la mail non parte e la risposta è la stessa; gli altri indirizzi e il quarto d’ora dopo no', async () => {
  const mails = vi.spyOn(console, 'info').mockImplementation(() => undefined)
  const warnings = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  const first = await requestLink('editor@example.com')
  for (let count = 1; count < MAX_LINKS; count += 1) await requestLink('Editor@example.com')
  expect(mails).toHaveBeenCalledTimes(MAX_LINKS)

  expect(await requestLink('editor@example.com')).toEqual(first)
  expect(mails).toHaveBeenCalledTimes(MAX_LINKS)
  expect(warnings).toHaveBeenCalledTimes(1)
  expect(warnings.mock.calls.flat().join(' ')).not.toContain('editor@example.com')

  await requestLink('other@example.com')
  expect(mails).toHaveBeenCalledTimes(MAX_LINKS + 1)

  await vi.advanceTimersByTimeAsync(LINK_TTL_SECONDS * 1000)
  await requestLink('editor@example.com')
  expect(mails).toHaveBeenCalledTimes(MAX_LINKS + 2)
})

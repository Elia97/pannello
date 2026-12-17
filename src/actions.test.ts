import { type ActionAPIContext, ActionError } from 'astro:actions'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { guardFormHandler, panelActions } from './actions.ts'
import { PanelError } from './save.ts'

const context = (host?: string) =>
  ({ request: new Request('http://site.example/', { headers: host ? { host } : {} }) }) as unknown as ActionAPIContext

type Handler = (data: FormData, context: ActionAPIContext) => Promise<unknown>
const handlerOf = (action: unknown) => (action as { handler: Handler }).handler

async function rejection(run: Promise<unknown>): Promise<ActionError> {
  const error = await run.catch((caught: unknown) => caught)
  expect(error).toBeInstanceOf(ActionError)
  return error as ActionError
}

afterEach(() => {
  vi.restoreAllMocks()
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
})

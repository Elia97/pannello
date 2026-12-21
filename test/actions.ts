import { type ActionAPIContext, ActionError } from 'astro:actions'
import { expect, vi } from 'vitest'

import { readAccessConfig } from '../src/access.ts'

const ACCESS_ENV = {
  PANEL_SESSION_SECRET: 'a-secret-that-is-at-least-32-chars-long',
  PANEL_ALLOWED_EMAILS: 'editor@example.com',
  PANEL_EMAIL_FROM: 'panel@example.com',
}

export function form(entries: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(entries)) data.set(key, value)
  return data
}

export function stubAccessEnv() {
  for (const [key, value] of Object.entries(ACCESS_ENV)) vi.stubEnv(key, value)
  return readAccessConfig(ACCESS_ENV) as NonNullable<ReturnType<typeof readAccessConfig>>
}

type Handler = (data: FormData, context: ActionAPIContext) => Promise<unknown>
export const handlerOf = (action: unknown) => (action as { handler: Handler }).handler

export async function rejection(run: Promise<unknown>): Promise<ActionError> {
  const error = await run.catch((caught: unknown) => caught)
  expect(error).toBeInstanceOf(ActionError)
  return error as ActionError
}

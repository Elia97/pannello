import type { CookieJar } from '../../src/access.ts'

export type ActionAPIContext = { request: Request; url: URL; cookies: CookieJar }

export class ActionError extends Error {
  readonly code: string

  constructor({ code, message }: { code: string; message: string }) {
    super(message)
    this.code = code
  }
}

export function isActionError(error: unknown): error is ActionError {
  return error instanceof ActionError
}

export function defineAction<T>(options: { accept: 'form'; handler: T }) {
  return options
}

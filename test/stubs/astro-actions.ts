export type ActionAPIContext = { request: Request }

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

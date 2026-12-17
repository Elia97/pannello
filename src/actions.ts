import { type ActionAPIContext, type ActionClient, ActionError, defineAction, isActionError } from 'astro:actions'
import { sections } from 'virtual:pannello/sections'

import type { PublishResult } from './content-store.ts'
import { messages } from './messages.ts'
import { PanelError, publishContent, type SaveResult, saveSection } from './save.ts'
import { resolveStore } from './store.ts'

type FormHandler<T> = (data: FormData, context: ActionAPIContext) => Promise<T>

// [HARD] Un errore che arriva ad Astro come non ActionError esce nel corpo del 500 con il suo
// message e senza log (callSafely e serializeActionResult in astro/dist/actions/runtime/server.js).
export function guardFormHandler<T>(scope: string, handler: FormHandler<T>): FormHandler<T> {
  return async (data, context) => {
    try {
      return await handler(data, context)
    } catch (error) {
      if (isActionError(error)) throw error
      if (error instanceof PanelError) throw new ActionError({ code: error.code, message: error.message })
      console.error(`[${scope}] unhandled error:`, error)
      throw new ActionError({ code: 'INTERNAL_SERVER_ERROR', message: messages.unexpected })
    }
  }
}

type FormAction<T> = ActionClient<T, 'form', undefined> & string

export function defineFormAction<T>(scope: string, handler: FormHandler<T>): FormAction<T> {
  return defineAction({ accept: 'form', handler: guardFormHandler(scope, handler) })
}

function storeFor(context: ActionAPIContext) {
  return resolveStore(context.request.headers, { dev: import.meta.env.DEV })
}

export const panelActions: { save: FormAction<SaveResult>; publish: FormAction<PublishResult> } = {
  save: defineFormAction('panel:save', (data, context) => saveSection(sections, storeFor(context), data)),
  publish: defineFormAction('panel:publish', (_data, context) => publishContent(storeFor(context))),
}

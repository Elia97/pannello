import { type ActionAPIContext, type ActionClient, ActionError, defineAction, isActionError } from 'astro:actions'
import { collections, languages, pages, route, site, theme } from 'virtual:pannello/sections'

import {
  type AccessConfig,
  accessLink,
  connectRequest,
  createLinkToken,
  endSession,
  isEmail,
  normalizeEmail,
  readAccessConfig,
  readSession,
  startSession,
  verifyLinkToken,
} from './access.ts'
import { readCloudinaryConfig, type SignedUpload, signUpload, uploadKind } from './cloudinary.ts'
import type { Preview, PublishResult } from './content-store.ts'
import { addEntry, type EntryRef, removeEntry, saveEntry } from './entries.ts'
import { takeLink } from './link-limit.ts'
import { sendAccessLink } from './mail.ts'
import { messages } from './messages.ts'
import { PanelError, previewContent, publishContent, type Saved, type SaveResult, saveSection } from './save.ts'
import { canEdit, resolveStore } from './store.ts'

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

function editorOf(context: ActionAPIContext) {
  const signedIn = readSession(readAccessConfig(), context.cookies) !== undefined
  return { dev: import.meta.env.DEV, signedIn }
}

function storeFor(context: ActionAPIContext) {
  return resolveStore(context, editorOf(context))
}

async function signFileUpload(data: FormData, context: ActionAPIContext): Promise<SignedUpload> {
  if (!canEdit(context, editorOf(context))) throw new PanelError('FORBIDDEN', messages.inactive)
  const config = readCloudinaryConfig()
  if (!config) throw new PanelError('FORBIDDEN', messages.uploadInactive)
  return signUpload(config, uploadKind(data.get('kind')))
}

function requireAccessConfig() {
  const config = readAccessConfig()
  if (!config) throw new PanelError('FORBIDDEN', messages.inactive)
  return config
}

export const REQUEST_LINK_MIN_MS = 2_000

function linkBase(context: ActionAPIContext): string {
  return import.meta.env.DEV ? context.url.origin : (site ?? context.url.origin)
}

async function mailLink(config: AccessConfig, email: string, context: ActionAPIContext): Promise<void> {
  if (!takeLink(email)) {
    console.warn('[panel:access] link limit reached for an allowed address: no mail sent')
    return
  }
  const request = connectRequest(context.url.searchParams)
  const link = accessLink(linkBase(context), route, createLinkToken(config, email), request)
  await sendAccessLink(config, email, link, { dev: import.meta.env.DEV, theme })
}

async function requestLink(data: FormData, context: ActionAPIContext): Promise<{ sent: true }> {
  const config = requireAccessConfig()
  const email = normalizeEmail(data.get('email'))
  if (!isEmail(email)) throw new PanelError('BAD_REQUEST', messages.invalidEmail)
  const floor = new Promise((resolve) => setTimeout(resolve, REQUEST_LINK_MIN_MS))
  if (config.allowed.has(email)) await mailLink(config, email, context)
  await floor
  return { sent: true }
}

async function signIn(data: FormData, context: ActionAPIContext): Promise<{ email: string }> {
  const config = requireAccessConfig()
  const email = verifyLinkToken(config, data.get('link'))
  if (!email) throw new PanelError('UNAUTHORIZED', messages.linkExpired)
  startSession(config, context.cookies, email)
  return { email }
}

async function signOut(_data: FormData, context: ActionAPIContext): Promise<{ signedOut: true }> {
  endSession(context.cookies)
  return { signedOut: true }
}

export const panelActions: {
  save: FormAction<SaveResult>
  publish: FormAction<PublishResult>
  preview: FormAction<Preview | null>
  saveEntry: FormAction<EntryRef & Saved>
  createEntry: FormAction<EntryRef>
  removeEntry: FormAction<Omit<EntryRef, 'entry'>>
  signUpload: FormAction<SignedUpload>
  requestLink: FormAction<{ sent: true }>
  signIn: FormAction<{ email: string }>
  signOut: FormAction<{ signedOut: true }>
} = {
  save: defineFormAction('panel:save', (data, context) =>
    saveSection(pages, collections, languages, storeFor(context), data),
  ),
  publish: defineFormAction('panel:publish', (_data, context) => publishContent(storeFor(context))),
  preview: defineFormAction('panel:preview', (_data, context) => previewContent(storeFor(context))),
  saveEntry: defineFormAction('panel:save-entry', (data, context) =>
    saveEntry(collections, languages, storeFor(context), data),
  ),
  createEntry: defineFormAction('panel:create-entry', (data, context) =>
    addEntry(collections, languages, storeFor(context), data),
  ),
  removeEntry: defineFormAction('panel:remove-entry', (data, context) =>
    removeEntry(collections, languages, storeFor(context), data),
  ),
  signUpload: defineFormAction('panel:sign-upload', signFileUpload),
  requestLink: defineFormAction('panel:request-link', requestLink),
  signIn: defineFormAction('panel:sign-in', signIn),
  signOut: defineFormAction('panel:sign-out', signOut),
}

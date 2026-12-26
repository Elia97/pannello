import type { z } from 'astro/zod'

import type { EntryFormat, PanelCollections } from './collections.ts'
import {
  ContentConflictError,
  type ContentStore,
  NothingToPublishError,
  type Preview,
  type PublishResult,
  StaleShaError,
  UnprotectedBaseError,
} from './content-store.ts'
import { type EntryContent, readEntry, rewriteEntry } from './entry-document.ts'
import { describeObject } from './fields.ts'
import { formDataToValues } from './form-values.ts'
import { messages } from './messages.ts'
import { fillReferences, type ReferenceSource, referenceErrors } from './references.ts'
import { omitDefaults } from './schema-defaults.ts'
import { findTarget, type PanelLanguages, type PanelPages } from './sections.ts'
import { type FieldErrors, validateContent } from './validation.ts'

export type PanelErrorCode = 'BAD_REQUEST' | 'UNAUTHORIZED' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT'

export class PanelError extends Error {
  readonly code: PanelErrorCode

  constructor(code: PanelErrorCode, message: string) {
    super(message)
    this.code = code
  }
}

export interface SaveResult {
  page: string
  section: string
  lang: string | undefined
  sha: string
  changed: boolean
}

export interface EditTarget {
  file: string
  schema: z.ZodObject
  format: EntryFormat
  lang: string | undefined
}

export interface Saved {
  sha: string
  changed: boolean
}

export function requireStore(store: ContentStore | undefined): ContentStore {
  if (!store) throw new PanelError('FORBIDDEN', messages.inactive)
  return store
}

export function submittedBody(data: FormData): string {
  const body = data.get('body')
  return typeof body === 'string' ? body.replaceAll('\r\n', '\n') : ''
}

export function validContent(schema: z.ZodObject, format: EntryFormat, data: FormData): EntryContent {
  const values = formDataToValues(describeObject(schema), data)
  if (!validateContent(schema, values).success) throw new PanelError('BAD_REQUEST', messages.invalid)
  return { values, body: format === 'markdown' ? submittedBody(data) : '' }
}

export function requireNoErrors(errors: FieldErrors): void {
  if (Object.keys(errors).length > 0) throw new PanelError('BAD_REQUEST', messages.invalid)
}

export async function saveFile(source: ReferenceSource, target: EditTarget, data: FormData): Promise<Saved> {
  const { store } = source
  const baseSha = data.get('sha')
  if (typeof baseSha !== 'string') throw new PanelError('BAD_REQUEST', messages.missingSection)
  const content = validContent(target.schema, target.format, data)
  const current = await store.read(target.file)
  const written = readEntry(current.text, target.format).values
  const fields = await fillReferences(source, describeObject(target.schema), target.lang, written)
  requireNoErrors(referenceErrors(fields, content.values))
  const values = omitDefaults(target.schema, written, content.values)
  const text = rewriteEntry(current.text, target.format, { ...content, values })
  if (text === current.text && current.sha === baseSha) return { sha: current.sha, changed: false }
  try {
    const saved = await store.write(target.file, text, baseSha, messages.commit(target.file))
    return { sha: saved.sha, changed: true }
  } catch (error) {
    if (error instanceof StaleShaError) throw new PanelError('CONFLICT', messages.stale)
    throw error
  }
}

export async function saveSection(
  pages: PanelPages,
  collections: PanelCollections,
  languages: PanelLanguages | null,
  store: ContentStore | undefined,
  data: FormData,
): Promise<SaveResult> {
  const source = { store: requireStore(store), collections, languages }
  const target = findTarget(pages, languages, {
    page: data.get('page'),
    section: data.get('section'),
    lang: data.get('lang'),
  })
  if (!target) throw new PanelError('BAD_REQUEST', messages.missingSection)
  const { page, section, lang, contentLang, file } = target
  const edit = { file, schema: target.entry.schema, format: 'yaml' as const, lang: contentLang }
  const saved = await saveFile(source, edit, data)
  return { page, section, lang, ...saved }
}

export async function publishContent(store: ContentStore | undefined): Promise<PublishResult> {
  const active = requireStore(store)
  if (!active.publish) throw new PanelError('BAD_REQUEST', messages.localPublish)
  try {
    return await active.publish()
  } catch (error) {
    if (error instanceof UnprotectedBaseError) throw new PanelError('FORBIDDEN', messages.unprotected)
    if (error instanceof NothingToPublishError) throw new PanelError('BAD_REQUEST', messages.nothingToPublish)
    if (error instanceof ContentConflictError) throw new PanelError('CONFLICT', messages.publishConflict)
    throw error
  }
}

export async function previewContent(store: ContentStore | undefined): Promise<Preview | null> {
  const active = requireStore(store)
  return (await active.preview?.()) ?? null
}

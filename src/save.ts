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
import { unknownFieldErrors } from './unknown-fields.ts'
import { type FieldErrors, validateContent } from './validation.ts'
import { UnreadableContentError } from './yaml-document.ts'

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

export interface SaveSource extends ReferenceSource {
  store: ContentStore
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

export function submittedContent(schema: z.ZodObject, format: EntryFormat, data: FormData): EntryContent {
  const values = formDataToValues(describeObject(schema), data)
  return { values, body: format === 'markdown' ? submittedBody(data) : '' }
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.keys(errors).length > 0
}

export function requireNoErrors(errors: FieldErrors): void {
  if (hasErrors(errors)) throw new PanelError('BAD_REQUEST', messages.invalid)
}

export function valueErrors(schema: z.ZodObject, values: EntryContent['values']): FieldErrors {
  const validation = validateContent(schema, values)
  return { ...unknownFieldErrors(describeObject(schema), values), ...(validation.success ? {} : validation.errors) }
}

export interface RevisedContent extends EntryContent {
  written?: EntryContent['values']
}

export interface Rewritten {
  errors: FieldErrors
  text: string
}

export async function rewriteContent(
  source: ReferenceSource,
  { schema, format, lang }: Omit<EditTarget, 'file'>,
  current: string,
  { written: revised, ...content }: RevisedContent,
): Promise<Rewritten> {
  const written = readEntry(current, format).values
  const fields = await fillReferences(source, describeObject(schema), lang, written)
  const errors = { ...referenceErrors(fields, content.values), ...valueErrors(schema, content.values) }
  if (hasErrors(errors)) return { errors, text: current }
  const values = omitDefaults(schema, revised ?? written, content.values)
  return { errors, text: rewriteEntry(current, format, { ...content, values }) }
}

async function rewriteSubmitted(
  source: ReferenceSource,
  target: EditTarget,
  current: string,
  content: EntryContent,
): Promise<string> {
  try {
    const { errors, text } = await rewriteContent(source, target, current, content)
    requireNoErrors(errors)
    return text
  } catch (error) {
    if (error instanceof UnreadableContentError)
      throw new PanelError('BAD_REQUEST', messages.saveUnreadable(target.file))
    throw error
  }
}

export async function saveFile(source: SaveSource, target: EditTarget, data: FormData): Promise<Saved> {
  const { store } = source
  const baseSha = data.get('sha')
  if (typeof baseSha !== 'string') throw new PanelError('BAD_REQUEST', messages.missingSection)
  const content = submittedContent(target.schema, target.format, data)
  const current = await store.read(target.file)
  const text = await rewriteSubmitted(source, target, current.text, content)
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

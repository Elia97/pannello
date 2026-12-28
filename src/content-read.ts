import type { z } from 'astro/zod'

import { type EntryFormat, findCollection, findEntry } from './collections.ts'
import type { ContentSource } from './content-list.ts'
import { findFile } from './entries.ts'
import { readEntry } from './entry-document.ts'
import { outlineFields } from './field-outline.ts'
import { describeObject } from './fields.ts'
import { messages } from './messages.ts'
import { listReferences } from './references.ts'
import { PanelError } from './save.ts'
import { findTarget, type PanelLanguages } from './sections.ts'

export const MAX_CONTENTS = 20
// Claude taglia un risultato oltre circa 150.000 caratteri (claude.com/docs/connectors/building).
export const MAX_RESULT_LENGTH = 140_000

interface ContentAddress {
  page?: string | undefined
  section?: string | undefined
  collection?: string | undefined
  entry?: string | undefined
}

export interface ReadRequest {
  contents: ContentAddress[]
  lang?: string | undefined
}

interface Located {
  address: ContentAddress
  shape: string
  file: string
  format: EntryFormat
  schema: z.ZodObject
  contentLang: string | undefined
  singleFile: boolean
  missing: string
}

function requestedLanguage(languages: PanelLanguages | null, lang: string | undefined): string | undefined {
  if (lang === undefined) return languages?.default
  if (!languages) throw new PanelError('BAD_REQUEST', messages.noLanguages)
  if (!languages.all.includes(lang)) throw new PanelError('BAD_REQUEST', messages.unknownLanguage(lang, languages.all))
  return lang
}

function locateSection(source: ContentSource, page: string, section: string, lang: string | undefined): Located {
  const { pages, languages } = source
  const target = findTarget(pages, languages, { page, section, lang })
  if (!target) {
    const known = Object.hasOwn(pages, page) ? pages[page] : undefined
    const message = known
      ? messages.unknownSection(page, section, Object.keys(known.sections))
      : messages.unknownPage(page, Object.keys(pages))
    throw new PanelError('NOT_FOUND', message)
  }
  const { entry, file, contentLang } = target
  return {
    address: { page, section },
    shape: JSON.stringify([page, section]),
    file,
    format: 'yaml',
    schema: entry.schema,
    contentLang,
    singleFile: languages !== null && entry.singleFile === true,
    missing: messages.unwrittenSection(page, section, contentLang),
  }
}

function locateEntry(source: ContentSource, collection: string, entry: string, lang: string | undefined): Located {
  const { collections, languages } = source
  const definition = findCollection(collections, collection)
  if (!definition) {
    throw new PanelError('NOT_FOUND', messages.unknownCollection(collection, Object.keys(collections)))
  }
  const singleFile = languages !== null && definition.singleFile === true
  const missing = messages.unknownEntry(collection, entry, singleFile ? undefined : lang)
  const target = findEntry(collections, languages, { collection, entry, lang })
  if (!target) throw new PanelError('NOT_FOUND', missing)
  const { file, contentLang } = target
  const { format, schema } = definition
  return {
    address: { collection, entry },
    shape: JSON.stringify([collection]),
    file,
    format,
    schema,
    contentLang,
    singleFile,
    missing,
  }
}

function locate(source: ContentSource, address: ContentAddress, lang: string | undefined): Located {
  const { page, section, collection, entry } = address
  const [inPage, inCollection] = [page ?? section, collection ?? entry].map((part) => part !== undefined)
  if (page !== undefined && section !== undefined && !inCollection) return locateSection(source, page, section, lang)
  if (collection !== undefined && entry !== undefined && !inPage) return locateEntry(source, collection, entry, lang)
  throw new PanelError('BAD_REQUEST', messages.unclearAddress)
}

async function readOne(source: ContentSource, address: ContentAddress, lang: string | undefined) {
  const located = locate(source, address, lang)
  const file = await findFile(source.store, located.file)
  if (!file) throw new PanelError('NOT_FOUND', located.missing)
  const { values, body } = readEntry(file.text, located.format)
  const content = {
    ...located.address,
    ...(located.singleFile && { singleFile: true }),
    sha: file.sha,
    values,
    ...(located.format === 'markdown' && { body }),
  }
  return { located, content }
}

async function allOrProblems<T>(work: Promise<T>[]): Promise<T[]> {
  const settled = await Promise.allSettled(work)
  const failures = settled.flatMap((result) => (result.status === 'rejected' ? [result.reason] : []))
  const unexpected = failures.find((reason) => !(reason instanceof PanelError))
  if (unexpected !== undefined) throw unexpected
  if (failures.length > 0) {
    throw new PanelError('NOT_FOUND', [...new Set(failures.map(({ message }) => message))].join('\n'))
  }
  return settled.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
}

async function describeShape(source: ContentSource, { schema, contentLang }: Located): Promise<string> {
  const fields = describeObject(schema)
  const references = await listReferences(source, fields, contentLang)
  return JSON.stringify({
    fields: outlineFields(fields),
    ...(references.size > 0 && { references: Object.fromEntries(references) }),
  })
}

export async function readContents(source: ContentSource, request: ReadRequest) {
  const lang = requestedLanguage(source.languages, request.lang)
  const unpublished = await source.store.unpublished?.()
  const read = await allOrProblems(request.contents.map((address) => readOne(source, address, lang)))
  const shapes = new Map(read.map(({ located }) => [located.shape, located]))
  const described = new Map(
    await Promise.all(
      [...shapes].map(async ([shape, located]) => [shape, await describeShape(source, located)] as const),
    ),
  )
  const schemas = [...new Set(described.values())]
  const schemaId = (shape: string) => String(schemas.indexOf(described.get(shape) ?? '') + 1)
  return {
    ...(lang !== undefined && { lang }),
    ...(unpublished !== undefined && { unpublished }),
    contents: read.map(({ located, content }) => ({ ...content, schema: schemaId(located.shape) })),
    schemas: Object.fromEntries(schemas.map((schema, index) => [String(index + 1), JSON.parse(schema)])),
  }
}

export async function readContentsText(source: ContentSource, request: ReadRequest): Promise<string> {
  const text = JSON.stringify(await readContents(source, request))
  if (text.length <= MAX_RESULT_LENGTH) return text
  const fitting = Math.floor((request.contents.length * MAX_RESULT_LENGTH) / text.length)
  throw new PanelError('BAD_REQUEST', messages.resultTooLong(request.contents.length, Math.max(1, fitting)))
}

import {
  allOrProblems,
  type ContentAddress,
  type Described,
  describeCollection,
  type Located,
  locate,
  requestedLanguage,
} from './content-address.ts'
import type { ContentSource } from './content-list.ts'
import { findFile } from './entries.ts'
import { type EntryContent, readEntry } from './entry-document.ts'
import { outlineFields } from './field-outline.ts'
import { describeObject } from './fields.ts'
import { messages } from './messages.ts'
import { listReferences } from './references.ts'
import { PanelError } from './save.ts'

export const MAX_CONTENTS = 20
// Claude taglia un risultato oltre circa 150.000 caratteri (claude.com/docs/connectors/building).
export const MAX_RESULT_LENGTH = 140_000

export interface ReadRequest {
  contents: ContentAddress[]
  lang?: string | undefined
}

interface ReadContent {
  located: Described
  content: Record<string, unknown>
}

function readLocated(text: string, { file, format }: Located): EntryContent {
  try {
    return readEntry(text, format)
  } catch {
    throw new PanelError('BAD_REQUEST', messages.unreadableFile(file))
  }
}

async function readOne(source: ContentSource, address: ContentAddress, lang: string | undefined): Promise<ReadContent> {
  const { page, section, collection, entry } = address
  if (collection !== undefined && page === undefined && section === undefined && entry === undefined) {
    const located = describeCollection(source, collection, lang)
    const written = {
      ...(located.singleFile && { singleFile: true }),
      ...(located.format === 'markdown' && { body: '' }),
    }
    return { located, content: { collection, ...written } }
  }
  const located = locate(source, address, lang)
  const file = await findFile(source.store, located.file)
  if (!file) throw new PanelError('NOT_FOUND', located.missing)
  const { values, body } = readLocated(file.text, located)
  const content = {
    ...located.address,
    ...(located.singleFile && { singleFile: true }),
    sha: file.sha,
    values,
    ...(located.format === 'markdown' && { body }),
  }
  return { located, content }
}

async function describeShape(source: ContentSource, { schema, contentLang }: Described): Promise<string> {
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

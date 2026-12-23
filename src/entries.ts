import type { z } from 'astro/zod'

import {
  type EntryTarget,
  entryFiles,
  entryFolder,
  entryIdOf,
  findCollection,
  findEntry,
  isEntryId,
  type PanelCollection,
  type PanelCollections,
  pickLanguage,
} from './collections.ts'
import {
  type ContentStore,
  EntryExistsError,
  MissingFileError,
  StaleShaError,
  type StoredFile,
} from './content-store.ts'
import { createEntry, readEntry } from './entry-document.ts'
import { unwrap } from './fields.ts'
import { messages } from './messages.ts'
import { PanelError, requireStore, type Saved, saveFile, validContent } from './save.ts'
import type { PanelLanguages } from './sections.ts'

export interface EntryRef {
  collection: string
  entry: string
  lang: string | undefined
}

export interface ListedEntry {
  id: string
  title: string
  draft: boolean
}

function requestedEntry(collections: PanelCollections, languages: PanelLanguages | null, data: FormData): EntryTarget {
  const target = findEntry(collections, languages, {
    collection: data.get('collection'),
    entry: data.get('entry'),
    lang: data.get('lang'),
  })
  if (!target) throw new PanelError('BAD_REQUEST', messages.missingEntry)
  return target
}

export async function findFile(store: ContentStore, path: string): Promise<StoredFile | undefined> {
  try {
    return await store.read(path)
  } catch (error) {
    if (error instanceof MissingFileError) return undefined
    throw error
  }
}

export async function saveEntry(
  collections: PanelCollections,
  languages: PanelLanguages | null,
  store: ContentStore | undefined,
  data: FormData,
): Promise<EntryRef & Saved> {
  const active = requireStore(store)
  const target = requestedEntry(collections, languages, data)
  const { file, definition } = target
  try {
    const saved = await saveFile(active, { file, schema: definition.schema, format: definition.format }, data)
    return { collection: target.collection, entry: target.entry, lang: target.lang, ...saved }
  } catch (error) {
    if (error instanceof MissingFileError) throw new PanelError('NOT_FOUND', messages.saveMissing)
    throw error
  }
}

export async function addEntry(
  collections: PanelCollections,
  languages: PanelLanguages | null,
  store: ContentStore | undefined,
  data: FormData,
): Promise<EntryRef> {
  const active = requireStore(store)
  const collection = data.get('collection')
  const definition = findCollection(collections, collection)
  if (!definition) throw new PanelError('BAD_REQUEST', messages.missingEntry)
  const entry = data.get('entry')
  if (!isEntryId(entry, languages)) throw new PanelError('BAD_REQUEST', messages.entryIdInvalid)
  const text = createEntry(definition.format, validContent(definition.schema, definition.format, data))
  const files = entryFiles(definition, entry, languages).map((path) => ({ path, text }))
  try {
    await active.create(files, messages.createCommit(`${definition.folder}/${entry}`))
  } catch (error) {
    if (error instanceof EntryExistsError) throw new PanelError('CONFLICT', messages.entryExists)
    throw error
  }
  return { collection: String(collection), entry, lang: pickLanguage(languages, data.get('lang')) }
}

export async function removeEntry(
  collections: PanelCollections,
  languages: PanelLanguages | null,
  store: ContentStore | undefined,
  data: FormData,
): Promise<Omit<EntryRef, 'entry'>> {
  const active = requireStore(store)
  const target = requestedEntry(collections, languages, data)
  const baseSha = data.get('sha')
  if (typeof baseSha !== 'string') throw new PanelError('BAD_REQUEST', messages.missingEntry)
  const others = entryFiles(target.definition, target.entry, languages).filter((file) => file !== target.file)
  try {
    await active.remove(
      { path: target.file, baseSha, others },
      messages.removeCommit(`${target.definition.folder}/${target.entry}`),
    )
  } catch (error) {
    if (error instanceof StaleShaError) throw new PanelError('CONFLICT', messages.staleRemove)
    throw error
  }
  return { collection: target.collection, lang: target.lang }
}

function entryValues(text: string, definition: PanelCollection): Record<string, unknown> {
  try {
    return readEntry(text, definition.format).values
  } catch {
    return {}
  }
}

function titleOf({ title }: Record<string, unknown>, fallback: string): string {
  return typeof title === 'string' && title.trim() !== '' ? title : fallback
}

export function entryTitle(text: string, definition: PanelCollection, fallback: string): string {
  return titleOf(entryValues(text, definition), fallback)
}

export async function listEntries(
  store: ContentStore,
  definition: PanelCollection,
  lang: string | undefined,
  languages: PanelLanguages | null,
): Promise<ListedEntry[]> {
  const files = await store.list(entryFolder(definition.folder, lang, languages))
  const draft = definition.schema.shape.draft as z.ZodType | undefined
  const draftByDefault = draft && unwrap(draft).defaultValue
  const entries: ListedEntry[] = []
  for (const file of files) {
    const id = entryIdOf(file.name, definition.format)
    if (!isEntryId(id, languages)) continue
    const values = entryValues(file.text, definition)
    entries.push({
      id,
      title: titleOf(values, id),
      draft: draft !== undefined && (values.draft ?? draftByDefault) === true,
    })
  }
  return entries
}

export async function countEntries(
  store: ContentStore,
  collections: PanelCollections,
  lang: string | undefined,
  languages: PanelLanguages | null,
): Promise<Record<string, number>> {
  const counts = await Promise.all(
    Object.entries(collections).map(async ([id, definition]) => {
      const entries = await listEntries(store, definition, lang, languages)
      return [id, entries.length] as const
    }),
  )
  return Object.fromEntries(counts)
}

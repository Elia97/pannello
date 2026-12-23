import {
  type EntryTarget,
  entryFile,
  entryFiles,
  findCollection,
  findEntry,
  isEntryId,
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
import { createEntry } from './entry-document.ts'
import { describeObject } from './fields.ts'
import { messages } from './messages.ts'
import { localizeReferences } from './references.ts'
import { PanelError, requireNoErrors, requireStore, type Saved, saveFile, validContent } from './save.ts'
import type { PanelLanguages } from './sections.ts'

export interface EntryRef {
  collection: string
  entry: string
  lang: string | undefined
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
  const source = { store: requireStore(store), collections, languages }
  const target = requestedEntry(collections, languages, data)
  const { file, definition, lang } = target
  try {
    const saved = await saveFile(source, { file, schema: definition.schema, format: definition.format, lang }, data)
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
  const source = { store: requireStore(store), collections, languages }
  const collection = data.get('collection')
  const definition = findCollection(collections, collection)
  if (!definition) throw new PanelError('BAD_REQUEST', messages.missingEntry)
  const entry = data.get('entry')
  if (!isEntryId(entry, languages)) throw new PanelError('BAD_REQUEST', messages.entryIdInvalid)
  const { values, body } = validContent(definition.schema, definition.format, data)
  const lang = pickLanguage(languages, data.get('lang'))
  const { localized, errors } = await localizeReferences(source, describeObject(definition.schema), values, lang)
  requireNoErrors(errors)
  const files = localized.map((own) => ({
    path: entryFile(definition, entry, own.lang, languages),
    text: createEntry(definition.format, { values: own.values, body }),
  }))
  try {
    await source.store.create(files, messages.createCommit(`${definition.folder}/${entry}`))
  } catch (error) {
    if (error instanceof EntryExistsError) throw new PanelError('CONFLICT', messages.entryExists)
    throw error
  }
  return { collection: String(collection), entry, lang }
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

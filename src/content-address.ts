import type { z } from 'astro/zod'

import { type EntryFormat, findCollection, findEntry, isEntryId, type PanelCollection } from './collections.ts'
import type { ContentSource } from './content-list.ts'
import type { NewEntry } from './entries.ts'
import { messages } from './messages.ts'
import { PanelError } from './save.ts'
import { contentLanguage, findTarget, type PanelLanguages } from './sections.ts'

export interface ContentAddress {
  page?: string | undefined
  section?: string | undefined
  collection?: string | undefined
  entry?: string | undefined
}

export interface Described {
  address: ContentAddress
  shape: string
  format: EntryFormat
  schema: z.ZodObject
  contentLang: string | undefined
  singleFile: boolean
}

export interface Located extends Described {
  file: string
  missing: string
}

export function requestedLanguage(languages: PanelLanguages | null, lang: string | undefined): string | undefined {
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

function requireCollection({ collections }: ContentSource, id: string): PanelCollection {
  const definition = findCollection(collections, id)
  if (!definition) throw new PanelError('NOT_FOUND', messages.unknownCollection(id, Object.keys(collections)))
  return definition
}

export function describeCollection(source: ContentSource, collection: string, lang: string | undefined): Described {
  const { languages } = source
  const definition = requireCollection(source, collection)
  return {
    address: { collection },
    shape: JSON.stringify([collection]),
    format: definition.format,
    schema: definition.schema,
    contentLang: contentLanguage(definition, lang, languages),
    singleFile: languages !== null && definition.singleFile === true,
  }
}

function locateEntry(source: ContentSource, collection: string, entry: string, lang: string | undefined): Located {
  const { collections, languages } = source
  const described = describeCollection(source, collection, lang)
  const missing = messages.unknownEntry(collection, entry, described.singleFile ? undefined : lang)
  const target = findEntry(collections, languages, { collection, entry, lang })
  if (!target) throw new PanelError('NOT_FOUND', missing)
  return { ...described, address: { collection, entry }, file: target.file, missing }
}

export function locateNewEntry(
  source: ContentSource,
  { page, section, collection, entry }: ContentAddress,
  lang: string | undefined,
): NewEntry {
  if (page !== undefined || section !== undefined || collection === undefined || entry === undefined) {
    throw new PanelError('BAD_REQUEST', messages.onlyEntriesAreNew)
  }
  const definition = requireCollection(source, collection)
  if (!isEntryId(entry, source.languages)) {
    throw new PanelError('BAD_REQUEST', messages.entryIdInvalid)
  }
  return { definition, entry, lang }
}

export function locate(source: ContentSource, address: ContentAddress, lang: string | undefined): Located {
  const { page, section, collection, entry } = address
  const [inPage, inCollection] = [page ?? section, collection ?? entry].map((part) => part !== undefined)
  if (page !== undefined && section !== undefined && !inCollection) return locateSection(source, page, section, lang)
  if (collection !== undefined && entry !== undefined && !inPage) return locateEntry(source, collection, entry, lang)
  throw new PanelError('BAD_REQUEST', messages.unclearAddress)
}

export async function allOrProblems<T>(work: Promise<T>[]): Promise<T[]> {
  const settled = await Promise.allSettled(work)
  const failures = settled.flatMap((result) => (result.status === 'rejected' ? [result.reason] : []))
  const unexpected = failures.find((reason) => !(reason instanceof PanelError))
  if (unexpected !== undefined) throw unexpected
  if (failures.length > 0) {
    throw new PanelError('NOT_FOUND', [...new Set(failures.map(({ message }) => message))].join('\n'))
  }
  return settled.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
}

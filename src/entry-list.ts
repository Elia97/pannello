import type { z } from 'astro/zod'

import { entryFolder, entryIdOf, isEntryId, type PanelCollection, type PanelCollections } from './collections.ts'
import type { ContentStore } from './content-store.ts'
import { readEntry } from './entry-document.ts'
import type { PanelLanguages } from './sections.ts'
import { textIn } from './translated-text.ts'
import { unwrap } from './unwrap.ts'

export interface ListedEntry {
  id: string
  title: string
  draft: boolean
}

function entryValues(text: string, definition: PanelCollection): Record<string, unknown> {
  try {
    return readEntry(text, definition.format).values
  } catch {
    return {}
  }
}

function titleOf(
  values: Record<string, unknown>,
  { titleField = 'title' }: PanelCollection,
  languages: PanelLanguages | null,
  fallback: string,
): string {
  const texts = [titleField, 'title'].map((key) => textIn(values[key], languages))
  return texts.find((text) => text.trim() !== '') ?? fallback
}

export function entryTitle(
  text: string,
  definition: PanelCollection,
  languages: PanelLanguages | null,
  fallback: string,
): string {
  return titleOf(entryValues(text, definition), definition, languages, fallback)
}

export async function listEntries(
  store: Pick<ContentStore, 'list'>,
  definition: PanelCollection,
  lang: string | undefined,
  languages: PanelLanguages | null,
): Promise<ListedEntry[]> {
  const files = await store.list(entryFolder(definition, lang, languages))
  const draft = definition.schema.shape.draft as z.ZodType | undefined
  const draftByDefault = draft && unwrap(draft).defaultValue
  const entries: ListedEntry[] = []
  for (const file of files) {
    const id = entryIdOf(file.name, definition.format)
    if (!isEntryId(id, languages)) continue
    const values = entryValues(file.text, definition)
    entries.push({
      id,
      title: titleOf(values, definition, languages, id),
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

import { contentLanguages, type PanelCollection, type PanelCollections } from './collections.ts'
import type { ContentStore } from './content-store.ts'
import { listEntries } from './entry-list.ts'
import type { PanelLanguages, PanelPages } from './sections.ts'

export interface ContentSource {
  store: ContentStore
  pages: PanelPages
  collections: PanelCollections
  languages: PanelLanguages | null
}

interface EntrySummary {
  id: string
  title: string
  languages?: string[]
  draft?: true | string[]
}

async function summarizeEntries(
  { store, languages }: ContentSource,
  definition: PanelCollection,
): Promise<EntrySummary[]> {
  const translated = languages !== null && !definition.singleFile
  const byLanguage = await Promise.all(
    contentLanguages(definition, languages).map(async (lang) => ({
      lang,
      entries: await listEntries(store, definition, lang, languages),
    })),
  )
  byLanguage.sort((a, b) => Number(b.lang === languages?.default) - Number(a.lang === languages?.default))
  const summaries = new Map<string, { title: string; found: string[]; drafts: string[] }>()
  for (const { lang = '', entries } of byLanguage) {
    for (const { id, title, draft } of entries) {
      const summary = summaries.get(id) ?? { title, found: [], drafts: [] }
      summary.found.push(lang)
      if (draft) summary.drafts.push(lang)
      summaries.set(id, summary)
    }
  }
  return [...summaries].map(([id, { title, found, drafts }]) => ({
    id,
    title,
    ...(translated && { languages: found }),
    ...(drafts.length > 0 && { draft: drafts.length === found.length ? true : drafts }),
  }))
}

export async function summarizeContent(source: ContentSource) {
  const { pages, collections, languages } = source
  return {
    languages: languages && { default: languages.default, all: languages.all },
    pages: Object.entries(pages).map(([id, { title, sections }]) => ({
      id,
      title,
      sections: Object.entries(sections).map(([section, entry]) => ({
        id: section,
        title: entry.title,
        ...(languages && entry.singleFile && { singleFile: true }),
      })),
    })),
    collections: await Promise.all(
      Object.entries(collections).map(async ([id, definition]) => ({
        id,
        title: definition.title,
        ...(languages && definition.singleFile && { singleFile: true }),
        entries: await summarizeEntries(source, definition),
      })),
    ),
  }
}

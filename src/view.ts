import {
  type EntryTarget,
  entryQuery,
  findCollection,
  findEntry,
  type PanelCollection,
  type PanelCollections,
  pickLanguage,
} from './collections.ts'
import { type PanelLanguages, type PanelPages, type PanelTarget, resolveTarget, targetQuery } from './sections.ts'

export interface CollectionView {
  collection: string
  definition: PanelCollection
  lang: string | undefined
}

export type PanelView =
  | { kind: 'section'; target: PanelTarget }
  | ({ kind: 'entries' } & CollectionView)
  | ({ kind: 'new' } & CollectionView)
  | { kind: 'entry'; target: EntryTarget }
  | { kind: 'remove'; target: EntryTarget }

function collectionView(
  collections: PanelCollections,
  languages: PanelLanguages | null,
  params: URLSearchParams,
): PanelView | undefined {
  const collection = params.get('collection')
  const definition = findCollection(collections, collection)
  if (!definition) return undefined
  const lang = pickLanguage(languages, params.get('lang'))
  const target = findEntry(collections, languages, { collection, entry: params.get('entry'), lang })
  if (target) return { kind: params.has('remove') ? 'remove' : 'entry', target }
  return { kind: params.has('new') ? 'new' : 'entries', collection: String(collection), definition, lang }
}

export function resolveView(
  pages: PanelPages,
  collections: PanelCollections,
  languages: PanelLanguages | null,
  params: URLSearchParams,
): PanelView | undefined {
  const view = collectionView(collections, languages, params)
  if (view) return view
  const target = resolveTarget(pages, languages, Object.fromEntries(params))
  if (target) return { kind: 'section', target }
  const [first] = Object.keys(collections)
  return first === undefined
    ? undefined
    : collectionView(collections, languages, new URLSearchParams({ collection: first }))
}

export function viewLang(view: PanelView): string | undefined {
  return view.kind === 'section' || view.kind === 'entry' || view.kind === 'remove' ? view.target.lang : view.lang
}

export function viewQuery(view: PanelView, lang = viewLang(view)): string {
  switch (view.kind) {
    case 'section':
      return targetQuery({ ...view.target, lang })
    case 'entry':
      return entryQuery({ ...view.target, lang })
    case 'remove':
      return `${entryQuery({ ...view.target, lang })}&remove`
    case 'new':
      return `${entryQuery({ collection: view.collection, lang })}&new`
    default:
      return entryQuery({ collection: view.collection, lang })
  }
}

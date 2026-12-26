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
  | { kind: 'home'; lang: string | undefined }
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
  const known = Object.hasOwn(pages, params.get('page') ?? '')
  const target = known ? resolveTarget(pages, languages, Object.fromEntries(params)) : undefined
  if (target) return { kind: 'section', target }
  const empty = Object.keys(pages).length === 0 && Object.keys(collections).length === 0
  return empty ? undefined : { kind: 'home', lang: pickLanguage(languages, params.get('lang')) }
}

export function viewLang(view: PanelView): string | undefined {
  return view.kind === 'section' || view.kind === 'entry' || view.kind === 'remove' ? view.target.lang : view.lang
}

export interface PanelPlace {
  home: boolean
  page?: string
  section?: string
  collection?: string
  lang: string | undefined
}

export function viewPlace(view: PanelView): PanelPlace {
  const place = { home: view.kind === 'home', lang: viewLang(view) }
  switch (view.kind) {
    case 'home':
      return place
    case 'section':
      return { ...place, page: view.target.page, section: view.target.section }
    case 'entry':
    case 'remove':
      return { ...place, collection: view.target.collection }
    default:
      return { ...place, collection: view.collection }
  }
}

export function viewQuery(view: PanelView, lang = viewLang(view)): string {
  switch (view.kind) {
    case 'home':
      return lang === undefined ? '' : new URLSearchParams({ lang }).toString()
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

export function canvasPath(route: string, languages: PanelLanguages | null, lang?: string): string {
  const path = `${route.replace(/\/$/, '')}/anteprima`
  // Con la lingua di default nell'indirizzo il routing i18n di Astro risponde 404 (prefixDefaultLocale: false).
  return languages && lang !== undefined && lang !== languages.default ? `${path}/${lang}` : path
}

export interface ViewCanvas {
  action: string
  languages: { lang: string; action: string }[]
  place: string
  kind: 'section' | 'entry'
}

export function viewCanvas(
  view: PanelView,
  route: string,
  languages: PanelLanguages | null,
  trail: { parent?: string | undefined; current: string },
): ViewCanvas | undefined {
  if (view.kind !== 'section' && view.kind !== 'entry') return undefined
  const { component, singleFile } = view.kind === 'section' ? view.target.entry : view.target.definition
  if (!component) return undefined
  const place = [trail.parent, trail.current].filter(Boolean).join(' › ')
  const choices = singleFile && languages && languages.all.length > 1 ? languages.all : []
  return {
    action: canvasPath(route, languages, view.target.lang),
    languages: choices.map((lang) => ({ lang, action: canvasPath(route, languages, lang) })),
    place,
    kind: view.kind,
  }
}

export function panelUrl(route: string, query: string, outcome?: string): string {
  const params = [query, outcome && `outcome=${outcome}`].filter(Boolean).join('&')
  return params ? `${route}?${params}` : route
}

export function goneUrl(route: string, { collection, lang }: EntryTarget): string {
  return panelUrl(route, entryQuery({ collection, lang }), 'missing')
}

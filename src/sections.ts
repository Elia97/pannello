import type { z } from 'astro/zod'

import { describeObject } from './fields.ts'

export type PanelComponent = (props: never) => unknown

export interface PanelSection {
  title: string
  file: string
  schema: z.ZodObject
  component?: PanelComponent
  singleFile?: boolean
}

export interface PanelPage {
  title: string
  sections: Record<string, PanelSection>
}

export type PanelPages = Record<string, PanelPage>

export interface PanelLanguages {
  default: string
  all: readonly string[]
}

export interface PanelTarget {
  page: string
  section: string
  lang: string | undefined
  contentLang: string | undefined
  entry: PanelSection
  file: string
}

export interface TargetRequest {
  page?: unknown
  section?: unknown
  lang?: unknown
}

export function definePanelPages<T extends PanelPages>(pages: T): T {
  for (const [page, { sections }] of Object.entries(pages)) {
    for (const [section, { schema }] of Object.entries(sections)) describeObject(schema, `${page}.${section}`)
  }
  return pages
}

function own<T>(record: Record<string, T>, key: unknown): T | undefined {
  return typeof key === 'string' && Object.hasOwn(record, key) ? record[key] : undefined
}

export function contentLanguage(
  { singleFile }: Pick<PanelSection, 'singleFile'>,
  lang: string | undefined,
  languages: PanelLanguages | null,
): string | undefined {
  return singleFile ? languages?.default : lang
}

export function localizedFile(file: string, lang: string | undefined, languages: PanelLanguages | null): string {
  if (!languages || lang === undefined || lang === languages.default) return file
  const slash = file.lastIndexOf('/')
  return `${file.slice(0, slash + 1)}${lang}/${file.slice(slash + 1)}`
}

function target(
  page: string,
  section: string,
  entry: PanelSection,
  lang: string | undefined,
  languages: PanelLanguages | null,
): PanelTarget {
  const contentLang = contentLanguage(entry, lang, languages)
  return { page, section, lang, contentLang, entry, file: localizedFile(entry.file, contentLang, languages) }
}

export function findTarget(
  pages: PanelPages,
  languages: PanelLanguages | null,
  request: TargetRequest,
): PanelTarget | undefined {
  const entry = own(own(pages, request.page)?.sections ?? {}, request.section)
  if (!entry) return undefined
  let lang: string | undefined
  if (languages) {
    if (typeof request.lang !== 'string' || !languages.all.includes(request.lang)) return undefined
    lang = request.lang
  }
  return target(String(request.page), String(request.section), entry, lang, languages)
}

export function resolveTarget(
  pages: PanelPages,
  languages: PanelLanguages | null,
  request: TargetRequest,
): PanelTarget | undefined {
  const pageIds = Object.keys(pages)
  const page = own(pages, request.page) ? String(request.page) : pageIds[0]
  const sections = page === undefined ? {} : (pages[page]?.sections ?? {})
  const section = own(sections, request.section) ? String(request.section) : Object.keys(sections)[0]
  const entry = own(sections, section)
  if (page === undefined || section === undefined || !entry) return undefined
  const lang =
    languages && typeof request.lang === 'string' && languages.all.includes(request.lang)
      ? request.lang
      : languages?.default
  return target(page, section, entry, lang, languages)
}

export function targetQuery(target: Pick<PanelTarget, 'page' | 'section' | 'lang'>): string {
  const params = new URLSearchParams({ page: target.page, section: target.section })
  if (target.lang !== undefined) params.set('lang', target.lang)
  return params.toString()
}

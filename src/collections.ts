import type { z } from 'astro/zod'

import { describeObject, type Field } from './fields.ts'
import { mapReferenceFields, type ReferenceField } from './map-fields.ts'
import { contentLanguage, type PanelComponent, type PanelLanguages } from './sections.ts'
import { isText } from './translated-text.ts'

export type EntryFormat = 'yaml' | 'markdown'

export interface PanelCollection {
  title: string
  folder: string
  format: EntryFormat
  schema: z.ZodObject
  component?: PanelComponent
  singleFile?: boolean
  titleField?: string
}

export type PanelCollections = Record<string, PanelCollection>

export interface EntryTarget {
  collection: string
  entry: string
  lang: string | undefined
  contentLang: string | undefined
  definition: PanelCollection
  file: string
}

export interface EntryRequest {
  collection?: unknown
  entry?: unknown
  lang?: unknown
}

function checkTitleField(fields: Field[], name: string, titleField: string): void {
  const field = fields.find(({ key }) => key === titleField)
  const readable = field && (field.kind === 'group' ? field.fields.every(isText) : isText(field))
  if (!readable) throw new Error(`panel: titleField "${titleField}" is not a text field of "${name}"`)
}

export function definePanelCollections<T extends PanelCollections>(collections: T): T {
  for (const [name, { schema, titleField }] of Object.entries(collections)) {
    const check = (field: ReferenceField, path: string) => {
      findReferenced(collections, field.collection, path)
      return field
    }
    const fields = describeObject(schema, name)
    mapReferenceFields(fields, check, name)
    if (titleField !== undefined) checkTitleField(fields, name, titleField)
  }
  return collections
}

const ENTRY_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function isEntryId(id: unknown, languages: PanelLanguages | null): id is string {
  return typeof id === 'string' && ENTRY_ID.test(id) && !languages?.all.includes(id)
}

function extension(format: EntryFormat): string {
  return format === 'markdown' ? '.md' : '.yml'
}

function isDefaultLanguage(lang: string | undefined, languages: PanelLanguages | null): boolean {
  return !languages || lang === undefined || lang === languages.default
}

export function contentLanguages(
  definition: PanelCollection,
  languages: PanelLanguages | null,
): readonly (string | undefined)[] {
  if (!languages) return [undefined]
  return definition.singleFile ? [languages.default] : languages.all
}

export function entryFolder(
  definition: PanelCollection,
  lang: string | undefined,
  languages: PanelLanguages | null,
): string {
  const own = contentLanguage(definition, lang, languages)
  return isDefaultLanguage(own, languages) ? definition.folder : `${definition.folder}/${own}`
}

export function referenceTo(id: string, lang: string | undefined, languages: PanelLanguages | null): string {
  return isDefaultLanguage(lang, languages) ? id : `${lang}/${id}`
}

export function unlocalizedId(id: string, languages: PanelLanguages | null): string {
  const slash = id.indexOf('/')
  return languages?.all.includes(id.slice(0, slash)) ? id.slice(slash + 1) : id
}

export function entryFile(
  definition: PanelCollection,
  id: string,
  lang: string | undefined,
  languages: PanelLanguages | null,
): string {
  return `${entryFolder(definition, lang, languages)}/${id}${extension(definition.format)}`
}

export function entryFiles(definition: PanelCollection, id: string, languages: PanelLanguages | null): string[] {
  return contentLanguages(definition, languages).map((lang) => entryFile(definition, id, lang, languages))
}

export function findCollection(collections: PanelCollections, id: unknown): PanelCollection | undefined {
  return typeof id === 'string' && Object.hasOwn(collections, id) ? collections[id] : undefined
}

export function findReferenced(collections: PanelCollections, name: string, path: string): PanelCollection {
  const definition = findCollection(collections, name)
  if (!definition) throw new Error(`panel: unknown collection "${name}" at "${path}"`)
  return definition
}

export function pickLanguage(languages: PanelLanguages | null, lang: unknown): string | undefined {
  if (!languages) return undefined
  return typeof lang === 'string' && languages.all.includes(lang) ? lang : languages.default
}

export function findEntry(
  collections: PanelCollections,
  languages: PanelLanguages | null,
  request: EntryRequest,
): EntryTarget | undefined {
  const definition = findCollection(collections, request.collection)
  if (!definition || !isEntryId(request.entry, languages)) return undefined
  if (languages && (typeof request.lang !== 'string' || !languages.all.includes(request.lang))) return undefined
  const lang = pickLanguage(languages, request.lang)
  const contentLang = contentLanguage(definition, lang, languages)
  const file = entryFile(definition, request.entry, lang, languages)
  return { collection: String(request.collection), entry: request.entry, lang, contentLang, definition, file }
}

export function entryQuery(target: { collection: string; entry?: string; lang: string | undefined }): string {
  const params = new URLSearchParams({ collection: target.collection })
  if (target.entry !== undefined) params.set('entry', target.entry)
  if (target.lang !== undefined) params.set('lang', target.lang)
  return params.toString()
}

export function entryIdOf(name: string, format: EntryFormat): string | undefined {
  const ext = extension(format)
  return name.endsWith(ext) ? name.slice(0, -ext.length) : undefined
}

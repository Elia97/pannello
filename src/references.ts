import {
  contentLanguages,
  findReferenced,
  type PanelCollection,
  type PanelCollections,
  referenceTo,
  unlocalizedId,
} from './collections.ts'
import type { ContentStore } from './content-store.ts'
import { listEntries } from './entry-list.ts'
import { describeObject, type Field, type ReferenceEntry } from './fields.ts'
import { withDefaults } from './form-values.ts'
import { mapFields, mapReferenceFields, type ReferenceField } from './map-fields.ts'
import { messages } from './messages.ts'
import { referenceId } from './reference-id.ts'
import { contentLanguage, type PanelLanguages } from './sections.ts'
import type { FieldErrors } from './validation.ts'

type Values = Record<string, unknown>

export interface ReferenceSource {
  store: Pick<ContentStore, 'list'>
  collections: PanelCollections
  languages: PanelLanguages | null
}

function mapReferences(
  fields: Field[],
  values: Values,
  visit: (id: string, field: ReferenceField, name: string) => string,
): Values {
  return mapFields(fields, values, (field, value, name, inside) => {
    if (field.kind !== 'reference' && field.kind !== 'references') return inside()
    const visited = (item: unknown) => {
      const id = referenceId(item)
      return id === undefined ? item : visit(id, field, name)
    }
    return Array.isArray(value) ? value.map(visited) : visited(value)
  })
}

function citedEntries(fields: Field[], written: Values): Map<string, Set<string>> {
  const cited = new Map<string, Set<string>>()
  mapReferences(fields, withDefaults(fields, written), (id, { collection }) => {
    cited.set(collection, (cited.get(collection) ?? new Set()).add(id))
    return id
  })
  return cited
}

export async function listReferences(
  { store, collections, languages }: ReferenceSource,
  fields: Field[],
  lang: string | undefined,
): Promise<Map<string, ReferenceEntry[]>> {
  const paths = new Map<string, string>()
  mapReferenceFields(fields, (field, path) => {
    paths.set(field.collection, path)
    return field
  })
  const listed = [...paths].map(async ([collection, path]) => {
    const definition = findReferenced(collections, collection, path)
    const own = contentLanguage(definition, lang, languages)
    const entries = await listEntries(store, definition, lang, languages)
    return [collection, entries.map(({ id, title }) => ({ id: referenceTo(id, own, languages), title }))] as const
  })
  return new Map(await Promise.all(listed))
}

export async function fillReferences(
  source: ReferenceSource,
  fields: Field[],
  lang: string | undefined,
  written?: Values,
): Promise<Field[]> {
  const listed = await listReferences(source, fields, lang)
  const cited = written ? citedEntries(fields, written) : new Map<string, Set<string>>()
  return mapReferenceFields(fields, (field) => {
    const present = listed.get(field.collection) ?? []
    const gone = [...(cited.get(field.collection) ?? [])].filter((id) => !present.some((entry) => entry.id === id))
    return { ...field, entries: [...present, ...gone.map((id) => ({ id, title: id, missing: true }))] }
  })
}

export function referenceErrors(
  fields: Field[],
  values: Values,
  message: (id: string) => string = messages.missingReference,
): FieldErrors {
  const errors: FieldErrors = {}
  mapReferences(fields, values, (id, { entries }, name) => {
    if (!entries.some((entry) => entry.id === id)) errors[name] ??= message(id)
    return id
  })
  return errors
}

export interface LocalizedValues {
  lang: string | undefined
  values: Values
}

export async function localizeReferences(
  source: ReferenceSource,
  definition: PanelCollection,
  values: Values,
  lang: string | undefined,
): Promise<{ localized: LocalizedValues[]; errors: FieldErrors }> {
  const { collections, languages } = source
  const fields = describeObject(definition.schema)
  const contentLang = contentLanguage(definition, lang, languages)
  const checked = await Promise.all(
    contentLanguages(definition, languages).map(async (target) => {
      const own = mapReferences(fields, values, (id, { collection }, name) => {
        const cited = contentLanguage(findReferenced(collections, collection, name), target, languages)
        return referenceTo(unlocalizedId(id, languages), cited, languages)
      })
      const missing = target === contentLang ? messages.missingReference : messages.untranslatedReference
      const message = (id: string) => missing(unlocalizedId(id, languages))
      const errors = referenceErrors(await fillReferences(source, fields, target), own, message)
      return { lang: target, values: own, errors }
    }),
  )
  const others = checked.filter((entry) => entry.lang !== contentLang)
  const errors = Object.assign({}, ...others.map((entry) => entry.errors))
  return {
    localized: checked.map(({ lang: target, values: own }) => ({ lang: target, values: own })),
    errors: { ...errors, ...checked.find((entry) => entry.lang === contentLang)?.errors },
  }
}

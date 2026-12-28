import type { Field, Union } from './fields.ts'
import { messages } from './messages.ts'
import { isRecord, type Values } from './records.ts'
import { type FieldErrors, fieldName } from './validation.ts'
import { fieldsOf, scalarOf } from './variants.ts'

export type Path = readonly (string | number)[]

// La forma a oggetto { id, collection } di reference(): createReference in astro/dist/content/runtime.js.
const REFERENCE_KEYS = ['id', 'collection']

function hasKnownType(shape: Field[] | Union, value: Record<string, unknown>): boolean {
  return Array.isArray(shape) || shape.variants.some((variant) => variant.value === value[shape.discriminator])
}

function unknownInRecord(shape: Field[] | Union, value: unknown, path: Path): Path[] {
  if (!isRecord(value) || !hasKnownType(shape, value)) return []
  const fields = new Map(fieldsOf(shape, value).map((field) => [field.key, field]))
  return Object.keys(value).flatMap((key) => {
    const field = fields.get(key)
    return field ? unknownInField(field, value[key], [...path, key]) : [[...path, key]]
  })
}

function unknownInReference(value: unknown, path: Path): Path[] {
  if (!isRecord(value)) return []
  return Object.keys(value).flatMap((key) => (REFERENCE_KEYS.includes(key) ? [] : [[...path, key]]))
}

function unknownInItem(field: Field, item: unknown, index: number, path: Path): Path[] {
  if (field.kind === 'references') return unknownInReference(item, path)
  if (field.kind === 'sequence') {
    const element = field.fields[index]
    return element ? unknownInField(element, item, path) : []
  }
  if (field.kind !== 'list') return []
  const scalar = scalarOf(field)
  return scalar ? unknownInField(scalar, item, path) : unknownInRecord(field.item, item, path)
}

function unknownInField(field: Field, value: unknown, path: Path): Path[] {
  if (field.kind === 'group') return unknownInRecord(field.fields, value, path)
  if (field.kind === 'union') return unknownInRecord(field, value, path)
  if (field.kind === 'reference') return unknownInReference(value, path)
  if (!Array.isArray(value)) return []
  return value.flatMap((item, index) => unknownInItem(field, item, index, [...path, index]))
}

export function unknownFieldErrors(fields: Field[], values: Values): FieldErrors {
  const paths = unknownInRecord(fields, values, [])
  return Object.fromEntries(paths.map((path) => [fieldName(path), messages.unknownField]))
}

export function withoutPaths(values: Values, paths: Path[]): Values {
  const kept = structuredClone(values)
  for (const path of paths) {
    const parent = path.slice(0, -1).reduce<unknown>((inner, key) => (inner as Values | undefined)?.[key], kept)
    if (isRecord(parent)) delete parent[String(path.at(-1))]
  }
  return kept
}

export function withoutUnknownFields(fields: Field[], values: Values): Values {
  return withoutPaths(values, unknownInRecord(fields, values, []))
}

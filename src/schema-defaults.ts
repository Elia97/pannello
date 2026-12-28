import { isDeepStrictEqual } from 'node:util'
import { z } from 'astro/zod'

import { describeField } from './fields.ts'
import { readsAsMissing } from './form-values.ts'
import { matchItems } from './match-items.ts'
import { isRecord, type Values } from './records.ts'
import { referenceId } from './reference-id.ts'
import { isTextOrList, referencedCollection, unionOptions } from './schema-shapes.ts'
import { sameLines } from './text-lines.ts'
import { unwrap } from './unwrap.ts'

function asRecord(value: unknown): Values {
  return isRecord(value) ? value : {}
}

function isSameType(schema: z.ZodType, first: unknown, second: unknown): boolean {
  if (!(schema instanceof z.ZodDiscriminatedUnion)) return true
  const { discriminator } = schema._zod.def
  return asRecord(first)[discriminator] === asRecord(second)[discriminator]
}

function omitInUnion(schema: z.ZodDiscriminatedUnion, current: unknown, next: Values): Values {
  const option = unionOptions(schema).get(String(next[schema._zod.def.discriminator]))
  return option ? omitDefaults(option, isSameType(schema, current, next) ? asRecord(current) : {}, next) : next
}

function isSameText(schema: z.ZodType, current: unknown, next: unknown): boolean {
  if (current === undefined) return false
  if (isTextOrList(schema)) return sameLines(current, next)
  return referencedCollection(schema) !== undefined && referenceId(current) === referenceId(next)
}

function omitInside(schema: z.ZodType, current: unknown, next: unknown): unknown {
  if (schema instanceof z.ZodObject) return omitDefaults(schema, asRecord(current), asRecord(next))
  if (schema instanceof z.ZodDiscriminatedUnion) return omitInUnion(schema, current, asRecord(next))
  if (isSameText(schema, current, next)) return current
  if (!Array.isArray(next)) return next
  const items: unknown[] = Array.isArray(current) ? current : []
  if (schema instanceof z.ZodArray) return omitInList(unwrap(schema.element as z.ZodType).schema, items, next)
  const elements = schema instanceof z.ZodTuple ? (schema._zod.def.items as z.ZodType[]) : []
  return next.map((item, index) => {
    const element = elements[index]
    return element ? omitInside(unwrap(element).schema, items[index], item) : item
  })
}

function likeness(schema: z.ZodType, written: unknown, item: unknown): number {
  if (!isSameType(schema, written, item)) return -1
  const [current, next] = [asRecord(written), asRecord(item)]
  return Object.keys(next).filter((key) => isDeepStrictEqual(current[key], next[key])).length
}

function omitInList(schema: z.ZodType, current: unknown[], next: unknown[]): unknown[] {
  const matches = matchItems(
    current,
    next,
    (written, item) => isDeepStrictEqual(omitInside(schema, written, item), written),
    (written, item) => likeness(schema, written, item),
  )
  return matches.map(({ item, equal }, index) => (equal ? item : omitInside(schema, item, next[index])))
}

function impliedValue(schema: z.ZodType): unknown {
  const { schema: field, required, defaultValue } = unwrap(schema)
  if (required || defaultValue !== undefined) return defaultValue
  if (field instanceof z.ZodBoolean) return false
  return field instanceof z.ZodArray ? [] : undefined
}

function isImplied(schema: z.ZodType, value: unknown): boolean {
  const implied = impliedValue(schema)
  if (implied === undefined) return false
  return isDeepStrictEqual(value, omitInside(unwrap(schema).schema, value, implied))
}

function staysEmpty(key: string, schema: z.ZodType, value: unknown): boolean {
  return value !== undefined && readsAsMissing(describeField(key, schema), value) && schema.safeParse(value).success
}

export function omitDefaults(schema: z.ZodObject, current: Values, next: Values): Values {
  const kept: Values = {}
  for (const key of new Set([...Object.keys(current), ...Object.keys(next)])) {
    const field = schema.shape[key] as z.ZodType | undefined
    if (!field) continue
    const written = current[key]
    const value = next[key]
    if (value === undefined) {
      if (staysEmpty(key, field, written)) kept[key] = written
    } else if (written !== undefined || !isImplied(field, value)) {
      kept[key] = omitInside(unwrap(field).schema, written, value)
    }
  }
  return kept
}

import { isDeepStrictEqual } from 'node:util'
import { z } from 'astro/zod'

import { describeField, unwrap } from './fields.ts'
import { readsAsMissing } from './form-values.ts'
import { referenceId } from './reference-id.ts'
import { isTextOrList, referencedCollection } from './schema-shapes.ts'
import { sameLines } from './text-lines.ts'

type Values = Record<string, unknown>

function asRecord(value: unknown): Values {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Values) : {}
}

function elementAt(schema: z.ZodType, index: number): z.ZodType | undefined {
  if (schema instanceof z.ZodTuple) return schema._zod.def.items[index] as z.ZodType | undefined
  return schema instanceof z.ZodArray ? (schema.element as z.ZodType) : undefined
}

function omitInside(schema: z.ZodType, current: unknown, next: unknown): unknown {
  if (schema instanceof z.ZodObject) return omitDefaults(schema, asRecord(current), asRecord(next))
  if (isTextOrList(schema)) return sameLines(current, next) ? current : next
  if (referencedCollection(schema) !== undefined) return referenceId(current) === referenceId(next) ? current : next
  if (!Array.isArray(next)) return next
  const items: unknown[] = Array.isArray(current) ? current : []
  return next.map((item, index) => {
    const element = elementAt(schema, index)
    return element ? omitInItem(unwrap(element).schema, [items[index], ...items], item) : item
  })
}

function omitInItem(schema: z.ZodType, candidates: unknown[], item: unknown): unknown {
  const unchanged = candidates.find((candidate) => isDeepStrictEqual(omitInside(schema, candidate, item), candidate))
  return unchanged ?? omitInside(schema, candidates[0], item)
}

function impliedValue(schema: z.ZodType): unknown {
  const { schema: field, required, defaultValue } = unwrap(schema)
  return !required && field instanceof z.ZodBoolean ? (defaultValue ?? false) : defaultValue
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

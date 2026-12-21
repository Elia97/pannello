import { isDeepStrictEqual } from 'node:util'
import { z } from 'astro/zod'

import { unwrap } from './fields.ts'

type Values = Record<string, unknown>

function asRecord(value: unknown): Values {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Values) : {}
}

function omitInside(schema: z.ZodType, current: unknown, next: unknown): unknown {
  if (schema instanceof z.ZodObject) return omitDefaults(schema, asRecord(current), asRecord(next))
  if (!(schema instanceof z.ZodArray && Array.isArray(next))) return next
  const { schema: element } = unwrap(schema.element as z.ZodType)
  const items = Array.isArray(current) ? current : []
  return next.map((item, index) => omitInside(element, items[index], item))
}

export function omitDefaults(schema: z.ZodObject, current: Values, next: Values): Values {
  const kept: Values = {}
  for (const [key, value] of Object.entries(next)) {
    const { schema: field, defaultValue } = unwrap(schema.shape[key] as z.ZodType)
    const written = current[key] !== undefined
    if (written || defaultValue === undefined || !isDeepStrictEqual(value, defaultValue))
      kept[key] = omitInside(field, current[key], value)
  }
  return kept
}

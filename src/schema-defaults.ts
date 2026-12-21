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

function impliedValue(schema: z.ZodType): unknown {
  const { schema: field, required, defaultValue } = unwrap(schema)
  return !required && field instanceof z.ZodBoolean ? (defaultValue ?? false) : defaultValue
}

export function omitDefaults(schema: z.ZodObject, current: Values, next: Values): Values {
  const kept: Values = {}
  for (const [key, value] of Object.entries(next)) {
    const field = schema.shape[key] as z.ZodType
    const implied = impliedValue(field)
    const written = current[key] !== undefined
    if (written || implied === undefined || !isDeepStrictEqual(value, implied))
      kept[key] = omitInside(unwrap(field).schema, current[key], value)
  }
  return kept
}

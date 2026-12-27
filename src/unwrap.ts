import { z } from 'astro/zod'

export interface PanelMeta {
  label?: string
  hint?: string
  widget?: 'textarea' | 'image' | 'pdf' | 'video'
  options?: Record<string, string>
}

export interface Unwrapped {
  schema: z.ZodType
  required: boolean
  defaultValue: unknown
  meta: PanelMeta
}

export function readMeta(schema: z.ZodType): PanelMeta {
  return (schema.meta() ?? {}) as PanelMeta
}

function toFormValue(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (Array.isArray(value)) return value.map(toFormValue)
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, toFormValue(inner)]))
}

export function unwrap(schema: z.ZodType): Unwrapped {
  let current = schema
  let required = true
  let defaultValue: unknown
  let meta: PanelMeta = readMeta(current)
  while (current instanceof z.ZodOptional || current instanceof z.ZodDefault) {
    if (current instanceof z.ZodOptional) required = false
    else defaultValue ??= toFormValue(current._zod.def.defaultValue)
    current = current.unwrap() as z.ZodType
    meta = { ...readMeta(current), ...meta }
  }
  return { schema: current, required, defaultValue, meta }
}

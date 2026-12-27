import { z } from 'astro/zod'

import { messages } from './messages.ts'
import { arrayLimits, type Choices, enumChoices, isTextOrList, referencedCollection } from './schema-shapes.ts'

interface PanelMeta {
  label?: string
  hint?: string
  widget?: 'textarea' | 'image' | 'pdf' | 'video'
  options?: Record<string, string>
}

interface FieldBase {
  key: string
  label: string
  hint?: string
  required: boolean
  defaultValue?: unknown
}

type InputType = 'url' | 'email' | 'tel'

interface TextLimits {
  minLength?: number
  maxLength?: number
  inputType?: InputType
}

export interface ReferenceEntry {
  id: string
  title: string
  missing?: boolean
}

interface ReferenceTarget {
  collection: string
  entries: readonly ReferenceEntry[]
}

export type Field =
  | (FieldBase & TextLimits & { kind: 'text' | 'textarea' | 'lines' })
  | (FieldBase & TextLimits & { kind: 'image' | 'pdf' | 'video' })
  | (FieldBase & { kind: 'number'; min?: number; max?: number; integer: boolean })
  | (FieldBase & Choices & { kind: 'choice' })
  | (FieldBase & Choices & { kind: 'choices'; max?: number })
  | (FieldBase & ReferenceTarget & { kind: 'reference' })
  | (FieldBase & ReferenceTarget & { kind: 'references'; min?: number; max?: number })
  | (FieldBase & { kind: 'group' | 'sequence'; fields: Field[] })
  | (FieldBase & { kind: 'list'; item: Field[]; max?: number })
  | (FieldBase & { kind: 'fixed'; value: string })
  | (FieldBase & { kind: 'date' })
  | (FieldBase & { kind: 'toggle' })

interface Unwrapped {
  schema: z.ZodType
  required: boolean
  defaultValue: unknown
  meta: PanelMeta
}

function readMeta(schema: z.ZodType): PanelMeta {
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

const INPUT_TYPES: Partial<Record<string, InputType>> = { url: 'url', email: 'email', e164: 'tel' }

function stringField(base: FieldBase, schema: z.ZodString | z.ZodStringFormat, meta: PanelMeta): Field {
  const format = schema instanceof z.ZodStringFormat ? schema._zod.def.format : undefined
  if (format === 'date' && meta.widget === undefined) return { ...base, kind: 'date' }
  const kind = meta.widget ?? 'text'
  const inputType = kind === 'text' && format !== undefined ? INPUT_TYPES[format] : undefined
  return {
    ...base,
    kind,
    ...(schema.minLength !== null && schema.minLength > 0 ? { minLength: schema.minLength } : {}),
    ...(schema.maxLength !== null ? { maxLength: schema.maxLength } : {}),
    ...(inputType === undefined ? {} : { inputType }),
  }
}

function bound(value: number | null): number | undefined {
  return value !== null && Math.abs(value) < Number.MAX_SAFE_INTEGER ? value : undefined
}

function numberField(base: FieldBase, schema: z.ZodNumber): Field {
  const min = bound(schema.minValue)
  const max = bound(schema.maxValue)
  return {
    ...base,
    kind: 'number',
    integer: schema.isInt,
    ...(min === undefined ? {} : { min }),
    ...(max === undefined ? {} : { max }),
  }
}

function arrayField(base: FieldBase, schema: z.ZodArray, names: PanelMeta['options'], path: string): Field {
  const { schema: element, defaultValue, meta } = unwrap(schema.element as z.ZodType)
  const { min, max } = arrayLimits(schema)
  const limit = max === undefined ? {} : { max }
  const collection = referencedCollection(element)
  if (collection !== undefined) {
    return { ...base, kind: 'references', collection, entries: [], ...(min === undefined ? {} : { min }), ...limit }
  }
  if (element instanceof z.ZodEnum) {
    return { ...base, kind: 'choices', ...enumChoices(element, names ?? meta.options, path), ...limit }
  }
  const item =
    element instanceof z.ZodObject
      ? describeObject(element, path)
      : [
          {
            ...describeField('value', element, path),
            label: meta.label ?? base.label,
            ...(defaultValue === undefined ? {} : { defaultValue }),
          },
        ]
  return { ...base, kind: 'list', item, ...limit }
}

function sequenceFields(schema: z.ZodTuple, path: string): Field[] {
  return schema._zod.def.items.map((item, index) => {
    const element = item as z.ZodType
    const at = `${path}.${index}`
    const { required, defaultValue, meta } = unwrap(element)
    if (!required || defaultValue !== undefined) throw new Error(`panel: unsupported optional element at "${at}"`)
    return { ...describeField(String(index), element, at), label: meta.label ?? String(index + 1) }
  })
}

function linesField(base: FieldBase): Field {
  return { ...base, kind: 'lines', hint: [messages.linesHint, base.hint].filter(Boolean).join(' ') }
}

export function isScalarList(field: Extract<Field, { kind: 'list' }>): boolean {
  return field.item.length === 1 && field.item[0]?.key === 'value'
}

function compositeField(base: FieldBase, schema: z.ZodType, meta: PanelMeta, path: string): Field | undefined {
  if (schema instanceof z.ZodObject) return { ...base, kind: 'group', fields: describeObject(schema, path) }
  if (schema instanceof z.ZodArray) return arrayField(base, schema, meta.options, path)
  if (isTextOrList(schema)) return linesField(base)
  const collection = referencedCollection(schema)
  if (collection !== undefined) return { ...base, kind: 'reference', collection, entries: [] }
  if (schema instanceof z.ZodTuple && schema._zod.def.rest === null)
    return { ...base, kind: 'sequence', fields: sequenceFields(schema, path) }
  return undefined
}

export function describeField(key: string, input: z.ZodType, path = key): Field {
  const { schema, required, defaultValue, meta } = unwrap(input)
  const base: FieldBase = {
    key,
    label: meta.label ?? key,
    ...(meta.hint === undefined ? {} : { hint: meta.hint }),
    required,
    ...(defaultValue === undefined ? {} : { defaultValue }),
  }

  if (schema instanceof z.ZodLiteral) return { ...base, kind: 'fixed', value: String(schema.value) }
  if (schema instanceof z.ZodEnum) return { ...base, kind: 'choice', ...enumChoices(schema, meta.options, path) }
  if (schema instanceof z.ZodString || schema instanceof z.ZodStringFormat) return stringField(base, schema, meta)
  if (schema instanceof z.ZodNumber) return numberField(base, schema)
  if (schema instanceof z.ZodDate) return { ...base, kind: 'date' }
  if (schema instanceof z.ZodBoolean) return { ...base, kind: 'toggle' }
  const composite = compositeField(base, schema, meta, path)
  if (composite) return composite
  throw new Error(`panel: unsupported schema type "${schema._zod.def.type}" at "${path}"`)
}

export function describeObject(schema: z.ZodObject, path?: string): Field[] {
  return Object.entries(schema.shape).map(([key, child]) =>
    describeField(key, child as z.ZodType, path === undefined ? key : `${path}.${key}`),
  )
}

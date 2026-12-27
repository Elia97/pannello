import { z } from 'astro/zod'

import { messages } from './messages.ts'
import {
  arrayLimits,
  type Choices,
  enumChoices,
  isTextOrList,
  referencedCollection,
  unionOptions,
} from './schema-shapes.ts'
import { type PanelMeta, readMeta, type Unwrapped, unwrap } from './unwrap.ts'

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

export interface Variant {
  value: string
  label: string
  hint?: string
  fields: Field[]
}

export interface Union {
  discriminator: string
  variants: Variant[]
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
  | (FieldBase & Union & { kind: 'union' })
  | (FieldBase & { kind: 'list'; item: Field[] | Union; scalar?: true; max?: number })
  | (FieldBase & { kind: 'fixed'; value: string })
  | (FieldBase & { kind: 'date' })
  | (FieldBase & { kind: 'toggle' })

export type ListField = Extract<Field, { kind: 'list' }>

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

function describeUnion(schema: z.ZodDiscriminatedUnion, path: string): Union {
  const { discriminator } = schema._zod.def
  const variants = [...unionOptions(schema, path)].map(([value, option]) => {
    const { label = value, hint } = readMeta(option)
    const fields = describeObject(option, `${path}.${value}`)
    const typeFirst = [
      ...fields.filter(({ key }) => key === discriminator),
      ...fields.filter(({ key }) => key !== discriminator),
    ]
    return { value, label, ...(hint === undefined ? {} : { hint }), fields: typeFirst }
  })
  return { discriminator, variants }
}

function describeItem(
  list: FieldBase,
  { schema, defaultValue, meta }: Unwrapped,
  path: string,
): Pick<ListField, 'item' | 'scalar'> {
  if (schema instanceof z.ZodObject) return { item: describeObject(schema, path) }
  if (schema instanceof z.ZodDiscriminatedUnion) return { item: describeUnion(schema, path) }
  const field = { ...describeField('value', schema, path), label: meta.label ?? list.label }
  return { item: [defaultValue === undefined ? field : { ...field, defaultValue }], scalar: true }
}

function arrayField(base: FieldBase, schema: z.ZodArray, names: PanelMeta['options'], path: string): Field {
  const item = unwrap(schema.element as z.ZodType)
  const { schema: element, meta } = item
  const { min, max } = arrayLimits(schema)
  const limit = max === undefined ? {} : { max }
  const collection = referencedCollection(element)
  if (collection !== undefined) {
    return { ...base, kind: 'references', collection, entries: [], ...(min === undefined ? {} : { min }), ...limit }
  }
  if (element instanceof z.ZodEnum) {
    return { ...base, kind: 'choices', ...enumChoices(element, names ?? meta.options, path), ...limit }
  }
  return { ...base, kind: 'list', ...describeItem(base, item, path), ...limit }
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

function compositeField(base: FieldBase, schema: z.ZodType, meta: PanelMeta, path: string): Field | undefined {
  if (schema instanceof z.ZodObject) return { ...base, kind: 'group', fields: describeObject(schema, path) }
  if (schema instanceof z.ZodArray) return arrayField(base, schema, meta.options, path)
  if (schema instanceof z.ZodDiscriminatedUnion) return { ...base, kind: 'union', ...describeUnion(schema, path) }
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

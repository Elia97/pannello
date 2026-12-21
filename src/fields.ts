import { z } from 'astro/zod'

interface PanelMeta {
  label?: string
  hint?: string
  widget?: 'textarea' | 'image'
}

interface FieldBase {
  key: string
  label: string
  hint?: string
  required: boolean
}

export type InputType = 'url' | 'email' | 'tel'

export type Field =
  | (FieldBase & {
      kind: 'text' | 'textarea' | 'image'
      minLength?: number
      maxLength?: number
      inputType?: InputType
    })
  | (FieldBase & { kind: 'number'; min?: number; max?: number; integer: boolean })
  | (FieldBase & { kind: 'choice'; options: readonly string[] })
  | (FieldBase & { kind: 'group'; fields: Field[] })
  | (FieldBase & { kind: 'list'; item: Field[]; max?: number })
  | (FieldBase & { kind: 'fixed'; value: string })
  | (FieldBase & { kind: 'date' | 'toggle' })

interface Unwrapped {
  schema: z.ZodType
  required: boolean
  meta: PanelMeta
}

function readMeta(schema: z.ZodType): PanelMeta {
  return (schema.meta() ?? {}) as PanelMeta
}

function unwrap(schema: z.ZodType): Unwrapped {
  let current = schema
  let required = true
  let meta: PanelMeta = readMeta(current)
  while (current instanceof z.ZodOptional || current instanceof z.ZodDefault) {
    if (current instanceof z.ZodOptional) required = false
    current = current.unwrap() as z.ZodType
    meta = { ...readMeta(current), ...meta }
  }
  return { schema: current, required, meta }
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

function arrayMax(schema: z.ZodArray): number | undefined {
  for (const check of schema._zod.def.checks ?? []) {
    const def = check._zod.def as { check: string; maximum?: number }
    if (def.check === 'max_length' && typeof def.maximum === 'number') return def.maximum
  }
  return undefined
}

export function describeField(key: string, input: z.ZodType, path = key): Field {
  const { schema, required, meta } = unwrap(input)
  const base: FieldBase = {
    key,
    label: meta.label ?? key,
    ...(meta.hint === undefined ? {} : { hint: meta.hint }),
    required,
  }

  if (schema instanceof z.ZodLiteral) return { ...base, kind: 'fixed', value: String(schema.value) }
  if (schema instanceof z.ZodEnum) return { ...base, kind: 'choice', options: schema.options.map(String) }
  if (schema instanceof z.ZodString || schema instanceof z.ZodStringFormat) return stringField(base, schema, meta)
  if (schema instanceof z.ZodNumber) return numberField(base, schema)
  if (schema instanceof z.ZodDate) return { ...base, kind: 'date' }
  if (schema instanceof z.ZodBoolean) return { ...base, kind: 'toggle' }
  if (schema instanceof z.ZodObject) return { ...base, kind: 'group', fields: describeObject(schema, path) }
  if (schema instanceof z.ZodArray) {
    const element = unwrap(schema.element as z.ZodType).schema
    const item =
      element instanceof z.ZodObject ? describeObject(element, path) : [describeField('value', element, path)]
    const max = arrayMax(schema)
    return { ...base, kind: 'list', item, ...(max === undefined ? {} : { max }) }
  }
  throw new Error(`panel: unsupported schema type "${schema._zod.def.type}" at "${path}"`)
}

export function describeObject(schema: z.ZodObject, path?: string): Field[] {
  return Object.entries(schema.shape).map(([key, child]) =>
    describeField(key, child as z.ZodType, path === undefined ? key : `${path}.${key}`),
  )
}

type Tree = { [key: string]: Tree | string }

function insert(tree: Tree, path: string[], value: string): void {
  const [head, ...rest] = path
  if (head === undefined) return
  if (rest.length === 0) {
    tree[head] = value
    return
  }
  const next = tree[head]
  const child: Tree = typeof next === 'object' ? next : {}
  tree[head] = child
  insert(child, rest, value)
}

function hasText(raw: Tree | string | undefined): boolean {
  if (typeof raw === 'string') return raw !== ''
  return raw !== undefined && Object.values(raw).some(hasText)
}

function toNumber(raw: Tree | string | undefined): number | string | undefined {
  if (typeof raw !== 'string' || raw.trim() === '') return undefined
  const value = Number(raw)
  return Number.isFinite(value) ? value : raw
}

function toValue(field: Field, raw: Tree | string | undefined): unknown {
  if (field.kind === 'fixed') return field.value
  if (field.kind === 'group') {
    if (!field.required && !hasText(raw)) return undefined
    return toObject(field.fields, typeof raw === 'object' ? raw : {})
  }
  if (field.kind === 'list') {
    if (typeof raw !== 'object') return []
    return Object.keys(raw)
      .sort((a, b) => Number(a) - Number(b))
      .map((index) => {
        const entry = raw[index]
        if (typeof entry !== 'object') return undefined
        if (field.item.length === 1 && field.item[0]?.key === 'value') return toValue(field.item[0], entry.value)
        return toObject(field.item, entry)
      })
  }
  if (field.kind === 'toggle') return raw === 'true'
  if (field.kind === 'number') return toNumber(raw)
  if (typeof raw !== 'string' || (raw === '' && !field.required)) return undefined
  return raw
}

function toObject(fields: Field[], tree: Tree): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const field of fields) {
    const value = toValue(field, tree[field.key])
    if (value !== undefined) result[field.key] = value
  }
  return result
}

export function formDataToValues(fields: Field[], data: FormData, prefix = 'content'): Record<string, unknown> {
  const tree: Tree = {}
  for (const [name, value] of data.entries()) {
    if (typeof value !== 'string' || !name.startsWith(`${prefix}.`)) continue
    insert(tree, name.slice(prefix.length + 1).split('.'), value)
  }
  return toObject(fields, tree)
}

import type { Field, Union } from './fields.ts'
import { isRecord, type Values } from './records.ts'
import { referenceId } from './reference-id.ts'
import { textLines, textOrList } from './text-lines.ts'
import { fieldsOf, type ListField, scalarOf } from './variants.ts'

type Tree = { [key: string]: Tree | string }

function emptyTree(): Tree {
  return Object.create(null)
}

function insert(tree: Tree, path: string[], value: string): void {
  const [head, ...rest] = path
  if (head === undefined) return
  if (rest.length === 0) {
    tree[head] = value
    return
  }
  const next = tree[head]
  const child = typeof next === 'object' ? next : emptyTree()
  tree[head] = child
  insert(child, rest, value)
}

function hasText(raw: Tree | string | undefined): boolean {
  if (typeof raw === 'string') return raw !== ''
  return raw !== undefined && Object.values(raw).some(hasText)
}

function isSwitch(field: Field): boolean {
  return field.kind === 'toggle' || field.kind === 'choice'
}

function hasContent(fields: Field[], raw: Tree | string | undefined): boolean {
  if (typeof raw !== 'object') return false
  const onlySwitches = fields.every(isSwitch)
  return fields.some((field) => {
    const value = raw[field.key]
    if (field.kind === 'group' || field.kind === 'sequence') return hasContent(field.fields, value)
    const untouched = isSwitch(field) && value === String(field.defaultValue)
    return hasText(value) && (onlySwitches || !untouched)
  })
}

function toNumber(raw: Tree | string | undefined): number | string | undefined {
  if (typeof raw !== 'string' || raw.trim() === '') return undefined
  const value = Number(raw)
  return Number.isFinite(value) ? value : raw
}

function byIndex(raw: Tree | string | undefined): (Tree | string | undefined)[] {
  if (typeof raw !== 'object') return []
  return Object.keys(raw)
    .sort((a, b) => Number(a) - Number(b))
    .map((index) => raw[index])
}

function toItem(field: ListField, entry: Tree | string | undefined): unknown {
  if (typeof entry !== 'object') return undefined
  const scalar = scalarOf(field)
  return scalar ? toValue(scalar, entry.value) : toObject(fieldsOf(field.item, entry), entry)
}

function toUnion(field: Extract<Field, { kind: 'union' }>, raw: Tree | string | undefined): unknown {
  return typeof raw === 'object' && raw[field.discriminator] ? toObject(fieldsOf(field, raw), raw) : undefined
}

function toFields(field: Extract<Field, { fields: Field[] }>, raw: Tree | string | undefined): unknown {
  if (!field.required && !hasContent(field.fields, raw)) return undefined
  const tree = typeof raw === 'object' ? raw : {}
  return field.kind === 'sequence'
    ? field.fields.map((item) => toValue(item, tree[item.key]))
    : toObject(field.fields, tree)
}

function toReferences(
  field: Extract<Field, { kind: 'references' }>,
  raw: Tree | string | undefined,
): unknown[] | undefined {
  const ids = byIndex(raw)
  return ids.length === 0 && !field.required && field.min ? undefined : ids
}

function toValue(field: Field, raw: Tree | string | undefined): unknown {
  if (field.kind === 'fixed') return field.value
  if (field.kind === 'group' || field.kind === 'sequence') return toFields(field, raw)
  if (field.kind === 'union') return toUnion(field, raw)
  if (field.kind === 'choices') return byIndex(raw)
  if (field.kind === 'reference') return referenceId(raw)
  if (field.kind === 'references') return toReferences(field, raw)
  if (field.kind === 'list') return byIndex(raw).map((entry) => toItem(field, entry))
  if (field.kind === 'toggle') return raw === 'true'
  if (field.kind === 'number') return toNumber(raw)
  if (field.kind === 'lines') return textOrList(raw)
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
  const tree = emptyTree()
  for (const [name, value] of data.entries()) {
    if (typeof value !== 'string' || !name.startsWith(`${prefix}.`)) continue
    const path = name.slice(prefix.length + 1).split('.')
    if (!path.includes('__proto__')) insert(tree, path, value.replaceAll('\r\n', '\n'))
  }
  return toObject(fields, tree)
}

function toRaw(value: unknown): Tree | string | undefined {
  if (value === undefined || value === null || value === false) return undefined
  if (typeof value !== 'object') return String(value)
  const raw = emptyTree()
  for (const [key, inner] of Object.entries(value)) {
    const child = toRaw(inner)
    if (child !== undefined) raw[key] = child
  }
  return raw
}

export function readsAsMissing(field: Field, value: unknown): boolean {
  const raw = field.kind === 'lines' ? textLines(value).join('\n') : toRaw(value)
  return toValue(field, raw) === undefined
}

function sequenceDefaults(field: Extract<Field, { fields: Field[] }>, value: unknown): unknown {
  if (value === undefined && !field.required) return undefined
  const items = value === undefined ? [] : value
  return Array.isArray(items) ? field.fields.map((item, index) => withDefault(item, items[index])) : items
}

function withDefault(field: Field, value: unknown): unknown {
  // Zod dà il default com'è, senza passarlo dallo schema: i default dei campi al suo interno non valgono.
  if (value === undefined && field.defaultValue !== undefined) return field.defaultValue
  if (field.kind === 'group') {
    if (value === undefined) return field.required ? withDefaults(field.fields, {}) : undefined
    return recordWithDefaults(field.fields, value)
  }
  if (field.kind === 'sequence') return sequenceDefaults(field, value)
  if (field.kind === 'union') return recordWithDefaults(field, value)
  return field.kind === 'list' && Array.isArray(value) ? value.map((item) => itemWithDefaults(field, item)) : value
}

function recordWithDefaults(shape: Field[] | Union, value: unknown): unknown {
  return isRecord(value) ? withDefaults(fieldsOf(shape, value), value) : value
}

function itemWithDefaults(field: ListField, item: unknown): unknown {
  const scalar = scalarOf(field)
  return scalar ? withDefault(scalar, item) : recordWithDefaults(field.item, item)
}

export function withDefaults(fields: Field[], values: Values): Values {
  const filled = { ...values }
  for (const field of fields) {
    const value = withDefault(field, values[field.key])
    if (value !== undefined) filled[field.key] = value
  }
  return filled
}

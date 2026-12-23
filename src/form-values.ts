import { type Field, isScalarList } from './fields.ts'
import { referenceId } from './reference-id.ts'
import { textLines, textOrList } from './text-lines.ts'

type Values = Record<string, unknown>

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

function toItem(field: Extract<Field, { kind: 'list' }>, entry: Tree | string | undefined): unknown {
  if (typeof entry !== 'object') return undefined
  const [scalar] = field.item
  return scalar && isScalarList(field) ? toValue(scalar, entry.value) : toObject(field.item, entry)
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
  const tree: Tree = {}
  for (const [name, value] of data.entries()) {
    if (typeof value !== 'string' || !name.startsWith(`${prefix}.`)) continue
    insert(tree, name.slice(prefix.length + 1).split('.'), value.replaceAll('\r\n', '\n'))
  }
  return toObject(fields, tree)
}

function toRaw(value: unknown): Tree | string | undefined {
  if (value === undefined || value === null || value === false) return undefined
  if (typeof value !== 'object') return String(value)
  const raw: Tree = {}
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

function isRecord(value: unknown): value is Values {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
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
    return isRecord(value) ? withDefaults(field.fields, value) : value
  }
  if (field.kind === 'sequence') return sequenceDefaults(field, value)
  if (field.kind === 'list' && Array.isArray(value))
    return value.map((item) => (isRecord(item) ? withDefaults(field.item, item) : item))
  return value
}

export function withDefaults(fields: Field[], values: Values): Values {
  const filled = { ...values }
  for (const field of fields) {
    const value = withDefault(field, values[field.key])
    if (value !== undefined) filled[field.key] = value
  }
  return filled
}

function controlPath(fields: Field[], [key, ...rest]: string[]): string[] {
  if (key === undefined) return []
  const field = fields.find((candidate) => candidate.key === key)
  if (field?.kind === 'group' || field?.kind === 'sequence') return [key, ...controlPath(field.fields, rest)]
  if (field?.kind === 'lines') return [key]
  const [index, ...inner] = rest
  if (field?.kind !== 'list' || index === undefined) return [key, ...rest]
  return [key, index, ...controlPath(field.item, isScalarList(field) ? ['value', ...inner] : inner)]
}

export function errorsByControl(fields: Field[], errors: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(errors).map(([name, message]) => {
      const [prefix = '', ...path] = name.split('.')
      return [[prefix, ...controlPath(fields, path)].join('.'), message]
    }),
  )
}

import type { Field, Union } from './fields.ts'
import { messages } from './messages.ts'
import { isRecord, type Values } from './records.ts'
import { referenceId } from './reference-id.ts'
import { textLines } from './text-lines.ts'
import { type Path, unknownFieldErrors, withoutPaths, withoutUnknownFields } from './unknown-fields.ts'
import { type FieldErrors, fieldName } from './validation.ts'
import { fieldsOf, scalarOf } from './variants.ts'

interface Patched {
  values: Values
  written: Values
  errors: FieldErrors
}

interface Finding {
  path: Path
  error?: string
}

const DAY = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}.*)?$/

function withoutNulls(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutNulls)
  if (!isRecord(value)) return value
  const kept = Object.entries(value).filter(([, inner]) => inner !== null)
  return Object.fromEntries(kept.map(([key, inner]) => [key, withoutNulls(inner)]))
}

function mergeFields(fields: Field[], written: Values, sent: Values): Values {
  const nested = fields.flatMap((field) => {
    const value = sent[field.key]
    const current = written[field.key] ?? field.defaultValue
    return isRecord(value) ? [[field.key, mergeInside(field, current, value)]] : []
  })
  return { ...written, ...sent, ...Object.fromEntries(nested) }
}

function mergeInside(field: Field, written: unknown, sent: Values): Values {
  const current = isRecord(written) ? written : {}
  if (field.kind === 'group') return mergeFields(field.fields, current, sent)
  if (field.kind !== 'union') return sent
  const { discriminator } = field
  const type = sent[discriminator] ?? current[discriminator]
  const own = type === current[discriminator] ? current : {}
  return mergeFields(fieldsOf(field, { [discriminator]: type }), own, sent)
}

// new Date() porta il 31 febbraio al 3 marzo.
function isDay(value: unknown): boolean {
  if (typeof value !== 'string' || !DAY.test(value)) return false
  const day = value.slice(0, 10)
  const read = new Date(`${day}T00:00:00Z`)
  return !Number.isNaN(read.getTime()) && read.toISOString().startsWith(day)
}

function isEmpty(field: Field, value: unknown): boolean {
  if (value === null) return true
  switch (field.kind) {
    case 'reference':
      return referenceId(value) === undefined
    case 'lines':
      return textLines(value).length === 0 && (value === '' || Array.isArray(value))
    case 'text':
    case 'textarea':
    case 'image':
    case 'pdf':
    case 'video':
      return value === '' && !field.required
    default:
      return value === ''
  }
}

function inRecord(shape: Field[] | Union, value: unknown, written: unknown, path: Path): Finding[] {
  if (!isRecord(value)) return []
  const current = isRecord(written) ? written : {}
  return fieldsOf(shape, value).flatMap((field) =>
    inField(field, value[field.key], current[field.key], [...path, field.key]),
  )
}

function isEmptyItem(field: Field, item: unknown): boolean {
  return item === null || (field.kind === 'references' && referenceId(item) === undefined)
}

function inItem(field: Field, item: unknown, index: number, path: Path): Finding[] {
  if (isEmptyItem(field, item)) return [{ path, error: messages.required }]
  if (field.kind === 'sequence') {
    const element = field.fields[index]
    return element ? inField(element, item, undefined, path) : []
  }
  if (field.kind !== 'list') return []
  const scalar = scalarOf(field)
  return scalar ? inField(scalar, item, undefined, path) : inRecord(field.item, item, undefined, path)
}

// z.coerce.date() e z.coerce.number() accettano senza errori null e true.
function typeError(field: Field, value: unknown): string | undefined {
  if (field.kind === 'date') return isDay(value) ? undefined : messages.notDate
  return field.kind === 'number' && typeof value !== 'number' ? messages.notNumber : undefined
}

function inField(field: Field, value: unknown, written: unknown, path: Path): Finding[] {
  if (value === written) return []
  if (isEmpty(field, value)) {
    return field.required && field.defaultValue === undefined ? [{ path, error: messages.required }] : [{ path }]
  }
  const error = typeError(field, value)
  if (error !== undefined) return [{ path, error }]
  if (field.kind === 'group') return inRecord(field.fields, value, written, path)
  if (field.kind === 'union') return inRecord(field, value, written, path)
  if (!Array.isArray(value)) return []
  return value.flatMap((item, index) => inItem(field, item, index, [...path, index]))
}

export function patchValues(fields: Field[], written: Values, sent: Values): Patched {
  const current = withoutNulls(withoutUnknownFields(fields, written)) as Values
  const merged = mergeFields(fields, current, sent)
  const findings = inRecord(fields, merged, current, [])
  const removed = findings.flatMap(({ path, error }) => (error === undefined ? [path] : []))
  const wrong = findings.flatMap(({ path, error }) => (error === undefined ? [] : [[fieldName(path), error]]))
  return {
    values: withoutPaths(merged, removed),
    written: withoutPaths(current, removed),
    errors: { ...unknownFieldErrors(fields, merged), ...Object.fromEntries(wrong) },
  }
}

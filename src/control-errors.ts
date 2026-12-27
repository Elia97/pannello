import type { Field, Union } from './fields.ts'
import type { Values } from './records.ts'
import type { FieldErrors } from './validation.ts'
import { chosenVariant, fieldsOf, type ListField, scalarOf } from './variants.ts'

function childOf(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null ? (value as Values)[key] : undefined
}

function itemPath(field: ListField, items: unknown, [index = '', ...rest]: string[]): string[] {
  const item = childOf(items, index)
  const scalar = scalarOf(field)
  if (scalar) return [index, ...controlPath([scalar], { value: item }, ['value', ...rest])]
  if (!Array.isArray(field.item) && rest[0] === field.item.discriminator) return [index]
  return [index, ...controlPath(fieldsOf(field.item, item), item, rest)]
}

function unionPath(union: Union, value: unknown, path: string[]): string[] {
  if (path.length === 0 && !chosenVariant(union, value)) return [union.discriminator]
  return controlPath(fieldsOf(union, value), value, path)
}

function controlPath(fields: Field[], values: unknown, [key, ...rest]: string[]): string[] {
  if (key === undefined) return []
  const field = fields.find((candidate) => candidate.key === key)
  const value = childOf(values, key)
  if (field?.kind === 'group' || field?.kind === 'sequence') return [key, ...controlPath(field.fields, value, rest)]
  if (field?.kind === 'union') return [key, ...unionPath(field, value, rest)]
  if (field?.kind === 'lines') return [key]
  if (field?.kind !== 'list' || rest.length === 0) return [key, ...rest]
  return [key, ...itemPath(field, value, rest)]
}

export function errorsByControl(fields: Field[], values: Values, errors: FieldErrors): FieldErrors {
  return Object.fromEntries(
    Object.entries(errors).map(([name, message]) => {
      const [prefix = '', ...path] = name.split('.')
      return [[prefix, ...controlPath(fields, values, path)].join('.'), message]
    }),
  )
}

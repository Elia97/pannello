import type { Field, Union } from './fields.ts'
import { isRecord, type Values } from './records.ts'
import { fieldsOf, scalarOf } from './variants.ts'

export type FieldVisitor = (field: Field, value: unknown, name: string, inside: () => unknown) => unknown

function mapRecord(shape: Field[] | Union, value: unknown, visit: FieldVisitor, name: string): unknown {
  return isRecord(value) ? mapFields(fieldsOf(shape, value), value, visit, name) : value
}

function mapInside(field: Field, value: unknown, visit: FieldVisitor, name: string): unknown {
  if (field.kind === 'group') return mapRecord(field.fields, value, visit, name)
  if (field.kind === 'union') return mapRecord(field, value, visit, name)
  if (!Array.isArray(value)) return value
  if (field.kind === 'sequence') {
    return field.fields.map((item, index) => mapField(item, value[index], visit, `${name}.${index}`))
  }
  if (field.kind !== 'list') return value
  const scalar = scalarOf(field)
  return value.map((item, index) =>
    scalar
      ? mapField(scalar, item, visit, `${name}.${index}.value`)
      : mapRecord(field.item, item, visit, `${name}.${index}`),
  )
}

function mapField(field: Field, value: unknown, visit: FieldVisitor, name: string): unknown {
  return visit(field, value, name, () => mapInside(field, value, visit, name))
}

export function mapFields(fields: Field[], values: Values, visit: FieldVisitor, prefix = 'content'): Values {
  const mapped = { ...values }
  for (const field of fields) {
    const value = values[field.key]
    if (value !== undefined) mapped[field.key] = mapField(field, value, visit, `${prefix}.${field.key}`)
  }
  return mapped
}

export type ReferenceField = Extract<Field, { kind: 'reference' | 'references' }>

type ReferenceVisitor = (field: ReferenceField, path: string) => Field

function mapVariants<T extends Union>(union: T, visit: ReferenceVisitor, path: string): T {
  const variants = union.variants.map((variant) => ({
    ...variant,
    fields: mapReferenceFields(variant.fields, visit, `${path}.${variant.value}`),
  }))
  return { ...union, variants }
}

export function mapReferenceFields(fields: Field[], visit: ReferenceVisitor, path?: string): Field[] {
  return fields.map((field) => {
    const at = path === undefined ? field.key : `${path}.${field.key}`
    if (field.kind === 'reference' || field.kind === 'references') return visit(field, at)
    if (field.kind === 'union') return mapVariants(field, visit, at)
    if (field.kind === 'list') {
      const { item } = field
      return {
        ...field,
        item: Array.isArray(item) ? mapReferenceFields(item, visit, at) : mapVariants(item, visit, at),
      }
    }
    if (field.kind !== 'group' && field.kind !== 'sequence') return field
    return { ...field, fields: mapReferenceFields(field.fields, visit, at) }
  })
}

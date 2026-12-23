import { type Field, isScalarList } from './fields.ts'

type Values = Record<string, unknown>

export type FieldVisitor = (field: Field, value: unknown, name: string, inside: () => unknown) => unknown

function isRecord(value: unknown): value is Values {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function mapInside(field: Field, value: unknown, visit: FieldVisitor, name: string): unknown {
  if (field.kind === 'group') return isRecord(value) ? mapFields(field.fields, value, visit, name) : value
  if (!Array.isArray(value)) return value
  if (field.kind === 'sequence') {
    return field.fields.map((item, index) => mapField(item, value[index], visit, `${name}.${index}`))
  }
  if (field.kind !== 'list') return value
  const [scalar] = field.item
  return value.map((item, index) => {
    if (scalar && isScalarList(field)) return mapField(scalar, item, visit, `${name}.${index}.value`)
    return isRecord(item) ? mapFields(field.item, item, visit, `${name}.${index}`) : item
  })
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

export function mapReferenceFields(
  fields: Field[],
  visit: (field: ReferenceField, path: string) => Field,
  path?: string,
): Field[] {
  return fields.map((field) => {
    const at = path === undefined ? field.key : `${path}.${field.key}`
    if (field.kind === 'reference' || field.kind === 'references') return visit(field, at)
    if (field.kind === 'list') return { ...field, item: mapReferenceFields(field.item, visit, at) }
    if (field.kind !== 'group' && field.kind !== 'sequence') return field
    return { ...field, fields: mapReferenceFields(field.fields, visit, at) }
  })
}

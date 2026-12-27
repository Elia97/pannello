import type { Field, Union, Variant } from './fields.ts'
import { isRecord } from './records.ts'

export type ListField = Extract<Field, { kind: 'list' }>

export type ItemType = Partial<Variant> & Pick<Variant, 'fields'>

const UNTYPED = '?'

function unknownVariant(discriminator: string, value: string): Variant {
  return {
    value,
    label: value,
    fields: [{ key: discriminator, label: discriminator, required: true, kind: 'fixed', value }],
  }
}

function variantOf({ discriminator, variants }: Union, value: unknown): Variant {
  const type = isRecord(value) ? value[discriminator] : undefined
  return variants.find((variant) => variant.value === type) ?? unknownVariant(discriminator, String(type || UNTYPED))
}

export function chosenVariant(union: Union, value: unknown): Variant | undefined {
  return value === undefined || value === null ? undefined : variantOf(union, value)
}

export function typeFields({ discriminator }: Union, variant: Variant | undefined): Field[] {
  return variant?.fields.filter((field) => field.key !== discriminator) ?? []
}

export function itemTypes(shape: Field[] | Union): ItemType[] {
  return Array.isArray(shape) ? [{ fields: shape }] : shape.variants
}

export function itemType(shape: Field[] | Union, value: unknown): ItemType {
  return Array.isArray(shape) ? { fields: shape } : variantOf(shape, value)
}

export function fieldsOf(shape: Field[] | Union, value: unknown): Field[] {
  return itemType(shape, value).fields
}

export function scalarOf({ item }: ListField): Field | undefined {
  const [first, ...others] = Array.isArray(item) ? item : []
  return first?.key === 'value' && others.length === 0 ? first : undefined
}

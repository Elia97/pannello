import type { Field, Union } from './fields.ts'
import { messages } from './messages.ts'

type Outline = Record<string, unknown>

function outlineUnion({ discriminator, variants }: Union): Outline {
  return { discriminator, variants: variants.map((variant) => ({ ...variant, fields: outlineFields(variant.fields) })) }
}

function outlineField(field: Field): Outline {
  switch (field.kind) {
    case 'choice':
    case 'choices': {
      const { names, ...rest } = field
      return { ...rest, ...(names && { names: Object.fromEntries(names) }) }
    }
    case 'reference':
    case 'references': {
      const { entries: _, ...rest } = field
      return rest
    }
    case 'lines': {
      const { hint = '', ...rest } = field
      const own = hint.replace(messages.linesHint, '').trim()
      return { ...rest, ...(own && { hint: own }) }
    }
    case 'group':
    case 'sequence':
      return { ...field, fields: outlineFields(field.fields) }
    case 'union':
      return { ...field, ...outlineUnion(field) }
    case 'list':
      return { ...field, item: Array.isArray(field.item) ? outlineFields(field.item) : outlineUnion(field.item) }
    default:
      return { ...field }
  }
}

export function outlineFields(fields: Field[]): Outline[] {
  return fields.map(outlineField)
}

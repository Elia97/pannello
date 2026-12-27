import type { Field } from '../src/fields.ts'
import { withDefaults } from '../src/form-values.ts'
import { mapFields } from '../src/map-fields.ts'

export function submit(values: Record<string, unknown>, data = new FormData(), prefix = 'content'): FormData {
  for (const [key, value] of Object.entries(values)) {
    const name = `${prefix}.${key}`
    if (typeof value === 'object' && value !== null) submit(value as Record<string, unknown>, data, name)
    else if (value !== false) data.set(name, String(value))
  }
  return data
}

export function submitForm(fields: Field[], values: Record<string, unknown>): FormData {
  const data = new FormData()
  mapFields(fields, withDefaults(fields, values), (_field, value, name, inside) => {
    if (typeof value === 'object') inside()
    else if (value !== false) data.set(name, String(value))
    return value
  })
  return data
}

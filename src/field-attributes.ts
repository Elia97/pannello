import type { Field } from './fields.ts'

export type InputField = Extract<Field, { kind: 'text' | 'textarea' | 'lines' | 'number' | 'date' }>

export interface FieldIds {
  id: string
  hint: string | undefined
  error: string | undefined
  describedBy: string | undefined
}

export function fieldIds(name: string, hint: string | undefined, error: string | undefined): FieldIds {
  const id = name.replaceAll('.', '-')
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  return { id, hint: hintId, error: errorId, describedBy: [hintId, errorId].filter(Boolean).join(' ') || undefined }
}

export function inputAttributes(field: InputField, value: string): Record<string, string | number | undefined> {
  switch (field.kind) {
    case 'number':
      return { type: 'number', value, min: field.min, max: field.max, step: field.integer ? '1' : 'any' }
    case 'date':
      return { type: 'date', value: value.slice(0, 10) }
    default:
      return { type: field.inputType ?? 'text', value, minlength: field.minLength, maxlength: field.maxLength }
  }
}

export interface Option {
  value: string
  index: number
  checked: boolean
}

export function choiceOptions(options: readonly string[], current: readonly unknown[]): Option[] {
  const chosen = options.filter((option) => current.includes(option))
  chosen.sort((a, b) => current.indexOf(a) - current.indexOf(b))
  const order = [...chosen, ...options.filter((option) => !current.includes(option))]
  return options.map((value) => ({ value, index: order.indexOf(value), checked: current.includes(value) }))
}

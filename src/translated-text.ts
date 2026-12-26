import type { Field } from './fields.ts'
import type { PanelLanguages } from './sections.ts'

export function isText(field: Field): boolean {
  return field.kind === 'text' || field.kind === 'textarea'
}

export function isTranslated(fields: Field[], languages: PanelLanguages | null): boolean {
  if (!languages || !fields.some((field) => field.key === languages.default)) return false
  return fields.every((field) => languages.all.includes(field.key) && isText(field))
}

export function textIn(value: unknown, languages: PanelLanguages | null): string {
  const text =
    languages && typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)[languages.default]
      : value
  return typeof text === 'string' ? text : ''
}

import type { Field } from './fields.ts'
import { languageName } from './form-state.ts'
import type { PanelLanguages } from './sections.ts'
import { isTranslated } from './translated-text.ts'

export function languageFields(fields: Field[], languages: PanelLanguages | null): Field[] {
  if (!isTranslated(fields, languages)) return fields
  return fields.map((field) => (field.label === field.key ? { ...field, label: languageName(field.key) } : field))
}

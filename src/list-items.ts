import type { Field } from './fields.ts'
import type { PanelLanguages } from './sections.ts'
import { isText, isTranslated, textIn } from './translated-text.ts'

const TITLE_KEYS = ['title', 'name']

function titleField(item: Field[], languages: PanelLanguages | null): Field | undefined {
  const texts = item.filter(
    (field) => isText(field) || (field.kind === 'group' && isTranslated(field.fields, languages)),
  )
  const named = TITLE_KEYS.map((key) => texts.find((field) => field.key === key)).find(Boolean)
  return named ?? texts[0]
}

export function titleKey(item: Field[], languages: PanelLanguages | null): string | undefined {
  if (isTranslated(item, languages)) return languages?.default
  const field = titleField(item, languages)
  return field?.kind === 'group' ? `${field.key}.${languages?.default}` : field?.key
}

export function titleText(item: Field[], value: unknown, languages: PanelLanguages | null): string {
  if (isTranslated(item, languages)) return textIn(value, languages).trim()
  const field = titleField(item, languages)
  if (!field) return ''
  const own = typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[field.key] : value
  return textIn(own, languages).trim()
}

export function openItems(name: string, count: number, errors: Record<string, string>): boolean[] {
  const wrong = Array.from({ length: count }, (_, index) =>
    Object.keys(errors).some((key) => key.startsWith(`${name}.${index}.`)),
  )
  return wrong.includes(true) ? wrong : wrong.map((_, index) => index === 0)
}

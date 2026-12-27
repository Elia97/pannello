import type { Field } from './fields.ts'
import type { PanelLanguages } from './sections.ts'
import { isText, isTranslated, textIn } from './translated-text.ts'

const TITLE_KEYS = ['title', 'name']

function titleFields(item: Field[], languages: PanelLanguages | null): Field[] {
  const texts = item.filter(
    (field) => isText(field) || (field.kind === 'group' && isTranslated(field.fields, languages)),
  )
  return [
    ...TITLE_KEYS.flatMap((key) => texts.filter((field) => field.key === key)),
    ...texts.filter((field) => !TITLE_KEYS.includes(field.key)),
  ]
}

export function titleKeys(item: Field[], languages: PanelLanguages | null): string[] {
  if (languages && isTranslated(item, languages)) return [languages.default]
  return titleFields(item, languages).map(({ kind, key }) => (kind === 'group' ? `${key}.${languages?.default}` : key))
}

export function titleText(item: Field[], value: unknown, languages: PanelLanguages | null): string {
  if (isTranslated(item, languages)) return textIn(value, languages).trim()
  const texts = titleFields(item, languages).map(({ key }) => {
    const own = typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : value
    return textIn(own, languages).trim()
  })
  return texts.find(Boolean) ?? ''
}

export function openItems(name: string, count: number, errors: Record<string, string>): boolean[] {
  const wrong = Array.from({ length: count }, (_, index) =>
    Object.keys(errors).some((key) => `${key}.`.startsWith(`${name}.${index}.`)),
  )
  return wrong.includes(true) ? wrong : wrong.map((_, index) => index === 0)
}

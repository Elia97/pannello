import type { Field } from './fields.ts'
import { isRecord } from './records.ts'
import type { PanelLanguages } from './sections.ts'
import { isText, isTranslated, textIn } from './translated-text.ts'
import { fieldsOf } from './variants.ts'

const TITLE_KEYS = ['title', 'name']

function titleFields(item: Field[], languages: PanelLanguages | null): Field[] {
  const texts = item.filter(
    (field) => isText(field) || (field.kind === 'group' && isTranslated(field.fields, languages)),
  )
  return [
    ...TITLE_KEYS.flatMap((key) => texts.filter((field) => field.key === key)),
    ...texts.filter((field) => !TITLE_KEYS.includes(field.key)),
    ...item.filter((field) => (field.kind === 'group' || field.kind === 'union') && !texts.includes(field)),
  ]
}

export function titleKeys(item: Field[], languages: PanelLanguages | null): string[] {
  if (languages && isTranslated(item, languages)) return [languages.default]
  return titleFields(item, languages).flatMap((field) => {
    if (field.kind === 'union') return [`${field.key}.${field.discriminator}`]
    if (field.kind !== 'group') return [field.key]
    return titleKeys(field.fields, languages).map((key) => `${field.key}.${key}`)
  })
}

export function titleText(item: Field[], value: unknown, languages: PanelLanguages | null): string {
  if (isTranslated(item, languages)) return textIn(value, languages).trim()
  const texts = titleFields(item, languages).map((field) => {
    const own = isRecord(value) ? value[field.key] : value
    if (field.kind === 'group' && isRecord(own)) return titleText(field.fields, own, languages)
    if (field.kind === 'union' && isRecord(own)) return titleText(fieldsOf(field, own), own, languages)
    return isText(field) ? textIn(own, languages).trim() : ''
  })
  return texts.find(Boolean) ?? ''
}

export function openItems(name: string, count: number, errors: Record<string, string>): boolean[] {
  const wrong = Array.from({ length: count }, (_, index) =>
    Object.keys(errors).some((key) => `${key}.`.startsWith(`${name}.${index}.`)),
  )
  return wrong.includes(true) ? wrong : wrong.map((_, index) => index === 0)
}

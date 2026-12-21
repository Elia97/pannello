import type { Field } from './fields.ts'

const TITLE_KEYS = ['title', 'name']

export function titleKey(item: Field[]): string | undefined {
  const texts = item.filter((field) => field.kind === 'text' || field.kind === 'textarea')
  const named = TITLE_KEYS.map((key) => texts.find((field) => field.key === key)).find(Boolean)
  return (named ?? texts[0])?.key
}

export function titleText(item: Field[], value: unknown): string {
  const key = titleKey(item)
  if (key === undefined) return ''
  const text = typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : value
  return typeof text === 'string' ? text.trim() : ''
}

export function openItems(name: string, count: number, errors: Record<string, string>): boolean[] {
  const wrong = Array.from({ length: count }, (_, index) =>
    Object.keys(errors).some((key) => key.startsWith(`${name}.${index}.`)),
  )
  return wrong.includes(true) ? wrong : wrong.map((_, index) => index === 0)
}

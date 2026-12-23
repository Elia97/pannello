import { type Field, isScalarList } from './fields.ts'

const START = '\u2062'
const END = '\u2063'
const ZERO = '\u200b'
const ONE = '\u200c'
const MARK = new RegExp(`${START}([${ZERO}${ONE}]*)${END}?`, 'g')
const ADDRESS = /^(?:\/|#|https?:|mailto:|tel:)/

export const BODY_FIELD = 'body'
export const BODY_START = 'pannello:body'
export const BODY_END = '/pannello:body'

function encode(name: string): string {
  const bits = [...new TextEncoder().encode(name)].map((byte) => byte.toString(2).padStart(8, '0')).join('')
  return `${START}${bits.replaceAll('0', ZERO).replaceAll('1', ONE)}${END}`
}

function decode(mark: string): string {
  const bytes = mark.replaceAll(ZERO, '0').replaceAll(ONE, '1').match(/.{8}/g) ?? []
  return new TextDecoder().decode(Uint8Array.from(bytes, (byte) => Number.parseInt(byte, 2)))
}

export function readMarks(marked: string): { text: string; names: string[] } {
  const names = [...marked.matchAll(MARK)].map(([, mark = '']) => decode(mark))
  return { text: marked.replace(MARK, ''), names: [...new Set(names)] }
}

function markText(text: string, name: string): string {
  if (ADDRESS.test(text)) return text
  const mark = encode(name)
  return text.replace(/[^\r\n]*\S[^\r\n]*/g, (line) => `${line}${mark}`)
}

function markLines(value: unknown, name: string): unknown {
  if (Array.isArray(value)) return value.map((item) => markLines(item, name))
  return typeof value === 'string' ? markText(value, name) : value
}

function markValue(field: Field, value: unknown, name: string): unknown {
  if (field.kind === 'text' || field.kind === 'textarea')
    return typeof value === 'string' && field.inputType === undefined ? markText(value, name) : value
  if (field.kind === 'lines') return markLines(value, name)
  if (field.kind === 'group')
    return field.fields[0]?.kind === 'image' ? value : markFields(field.fields, value as Record<string, unknown>, name)
  if (!Array.isArray(value)) return value
  if (field.kind === 'sequence')
    return field.fields.map((item, index) => markValue(item, value[index], `${name}.${index}`))
  if (field.kind !== 'list') return value
  const [scalar] = field.item
  return value.map((item, index) =>
    scalar && isScalarList(field)
      ? markValue(scalar, item, `${name}.${index}.value`)
      : markFields(field.item, item, `${name}.${index}`),
  )
}

export function markFields(fields: Field[], values: Record<string, unknown>, prefix = 'content') {
  const marked = { ...values }
  for (const field of fields) {
    const value = values[field.key]
    if (value !== undefined) marked[field.key] = markValue(field, value, `${prefix}.${field.key}`)
  }
  return marked
}

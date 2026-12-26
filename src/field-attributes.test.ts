import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { choiceOptions, fieldIds, type InputField, inputAttributes } from './field-attributes.ts'
import { describeField } from './fields.ts'

const attributes = (schema: z.ZodType, value: string) =>
  inputAttributes(describeField('field', schema) as InputField, value)

describe('fieldIds', () => {
  it('lega il campo al suo aiuto e al suo errore, quando ci sono', () => {
    expect(fieldIds('content.cta.url', 'A hint', 'An error')).toEqual({
      id: 'content-cta-url',
      hint: 'content-cta-url-hint',
      error: 'content-cta-url-error',
      describedBy: 'content-cta-url-hint content-cta-url-error',
    })
    expect(fieldIds('content.title', undefined, undefined)).toEqual({
      id: 'content-title',
      hint: undefined,
      error: undefined,
      describedBy: undefined,
    })
  })
})

describe('inputAttributes', () => {
  it('dà il tipo e i limiti dello schema', () => {
    expect(attributes(z.string().min(2).max(80), 'Title')).toEqual({
      type: 'text',
      value: 'Title',
      minlength: 2,
      maxlength: 80,
    })
    expect(attributes(z.email(), 'a@example.com')).toMatchObject({ type: 'email' })
    expect(attributes(z.number().int().min(0), '3')).toMatchObject({ type: 'number', value: '3', min: 0, step: '1' })
    expect(attributes(z.number().max(5), '3')).toMatchObject({ max: 5, step: 'any' })
    expect(attributes(z.coerce.date(), '2026-01-01T00:00:00.000Z')).toEqual({ type: 'date', value: '2026-01-01' })
  })
})

describe('choiceOptions', () => {
  it('mostra le opzioni nell’ordine dello schema, e salva quelle del file nel loro', () => {
    expect(choiceOptions(['news', 'guide', 'case'], ['case', 'news'])).toEqual([
      { value: 'news', label: 'news', index: 1, checked: true },
      { value: 'guide', label: 'guide', index: 2, checked: false },
      { value: 'case', label: 'case', index: 0, checked: true },
    ])
  })

  it('mostra il nome di un’opzione, e il valore del file dove un nome non c’è', () => {
    const options = choiceOptions(['news', 'constructor'], ['news'], new Map([['news', 'News item']]))
    expect(options.map(({ value, label }) => [value, label])).toEqual([
      ['news', 'News item'],
      ['constructor', 'constructor'],
    ])
  })

  it('senza un valore nessuna è segnata', () => {
    expect(choiceOptions(['start', 'center'], [undefined]).map(({ checked }) => checked)).toEqual([false, false])
  })
})

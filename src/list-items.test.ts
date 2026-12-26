import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { languages } from '../test/fixtures/sections.ts'
import { describeObject } from './fields.ts'
import { openItems, titleKey, titleText } from './list-items.ts'

const card = describeObject(
  z.strictObject({ order: z.number(), service: z.string(), name: z.string(), title: z.string().optional() }),
)
const link = describeObject(z.strictObject({ label: z.string(), url: z.string() }))
const numbers = describeObject(z.strictObject({ order: z.number() }))

describe('il titolo di un elemento', () => {
  it('è il campo title o name, altrimenti il primo testo', () => {
    expect(titleKey(card, null)).toBe('title')
    expect(
      titleKey(
        card.filter((field) => field.key !== 'title'),
        null,
      ),
    ).toBe('name')
    expect(titleKey(link, null)).toBe('label')
    expect(titleKey(numbers, null)).toBeUndefined()
  })

  it('legge il testo dell’elemento, anche in una lista di valori', () => {
    expect(titleText(link, { label: ' Contact ', url: '/contact' }, null)).toBe('Contact')
    expect(titleText(link, 'Contact', null)).toBe('Contact')
    expect(titleText(link, {}, null)).toBe('')
    expect(titleText(numbers, { order: 1 }, null)).toBe('')
  })
})

describe('il titolo tradotto di un elemento', () => {
  const both = z.strictObject({ en: z.string(), it: z.string() })
  const place = describeObject(z.strictObject({ icon: z.string(), title: both.optional() }))
  const paragraph = describeObject(both)

  it('è il campo della lingua di default, dentro il titolo o nell’elemento stesso', () => {
    expect(titleKey(place, languages)).toBe('title.it')
    expect(titleKey(paragraph, languages)).toBe('it')
    expect(titleText(place, { icon: 'x', title: { it: ' Sala ', en: 'Hall' } }, languages)).toBe('Sala')
    expect(titleText(place, { icon: 'x' }, languages)).toBe('')
    expect(titleText(paragraph, { it: 'Uno', en: 'One' }, languages)).toBe('Uno')
  })

  it('un gruppo che non ha solo lingue del sito non è un testo tradotto', () => {
    const mixed = describeObject(z.strictObject({ title: z.strictObject({ it: z.string(), size: z.string() }) }))
    const partial = describeObject(z.strictObject({ title: z.strictObject({ en: z.string() }) }))
    const numbers = describeObject(z.strictObject({ title: z.strictObject({ it: z.number(), en: z.number() }) }))
    for (const item of [mixed, partial, numbers]) expect(titleKey(item, languages)).toBeUndefined()
    expect(titleKey(place, null)).toBe('icon')
  })
})

describe('openItems', () => {
  it('apre il primo, o quelli con un errore', () => {
    expect(openItems('content.cards', 3, {})).toEqual([true, false, false])
    expect(openItems('content.cards', 3, { 'content.title': 'x' })).toEqual([true, false, false])
    expect(openItems('content.cards', 3, { 'content.cards.1.title': 'x' })).toEqual([false, true, false])
    expect(openItems('content.cards', 0, {})).toEqual([])
  })
})

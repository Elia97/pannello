import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { languages } from '../test/fixtures/sections.ts'
import { describeObject } from './fields.ts'
import { openItems, titleKeys, titleText } from './list-items.ts'

const card = describeObject(
  z.strictObject({ order: z.number(), service: z.string(), name: z.string(), title: z.string().optional() }),
)
const link = describeObject(z.strictObject({ label: z.string(), url: z.string() }))
const numbers = describeObject(z.strictObject({ order: z.number() }))

describe('il titolo di un elemento', () => {
  it('è il campo title o name, altrimenti gli altri testi nel loro ordine', () => {
    expect(titleKeys(card, null)).toEqual(['title', 'name', 'service'])
    expect(titleKeys(link, null)).toEqual(['label', 'url'])
    expect(titleKeys(numbers, null)).toEqual([])
  })

  it('prende il primo testo scritto dell’elemento, anche in una lista di valori', () => {
    expect(titleText(link, { label: ' Contact ', url: '/contact' }, null)).toBe('Contact')
    expect(titleText(link, { label: ' ', url: '/contact' }, null)).toBe('/contact')
    expect(titleText(card, { order: 1, service: 'Web', name: '' }, null)).toBe('Web')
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
    expect(titleKeys(place, languages)).toEqual(['title.it', 'icon'])
    expect(titleKeys(paragraph, languages)).toEqual(['it'])
    expect(titleText(place, { icon: 'x', title: { it: ' Sala ', en: 'Hall' } }, languages)).toBe('Sala')
    expect(titleText(place, { icon: 'x' }, languages)).toBe('x')
    expect(titleText(place, {}, languages)).toBe('')
    expect(titleText(paragraph, { it: 'Uno', en: 'One' }, languages)).toBe('Uno')
  })

  it('un gruppo che non ha solo lingue del sito non è un testo tradotto', () => {
    const mixed = describeObject(z.strictObject({ title: z.strictObject({ it: z.string(), size: z.string() }) }))
    const partial = describeObject(z.strictObject({ title: z.strictObject({ en: z.string() }) }))
    const numbers = describeObject(z.strictObject({ title: z.strictObject({ it: z.number(), en: z.number() }) }))
    for (const item of [mixed, partial, numbers]) expect(titleKeys(item, languages)).toEqual([])
    expect(titleKeys(place, null)).toEqual(['icon'])
  })
})

describe('openItems', () => {
  it('apre il primo, o quelli con un errore', () => {
    expect(openItems('content.cards', 3, {})).toEqual([true, false, false])
    expect(openItems('content.cards', 3, { 'content.title': 'x' })).toEqual([true, false, false])
    expect(openItems('content.cards', 3, { 'content.cards.1.title': 'x' })).toEqual([false, true, false])
    expect(openItems('content.cards', 3, { 'content.cards.2': 'x' })).toEqual([false, false, true])
    expect(openItems('content.cards', 0, {})).toEqual([])
  })
})

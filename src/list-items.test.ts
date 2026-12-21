import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { describeObject } from './fields.ts'
import { openItems, titleKey, titleText } from './list-items.ts'

const card = describeObject(
  z.strictObject({ order: z.number(), service: z.string(), name: z.string(), title: z.string().optional() }),
)
const link = describeObject(z.strictObject({ label: z.string(), url: z.string() }))
const numbers = describeObject(z.strictObject({ order: z.number() }))

describe('il titolo di un elemento', () => {
  it('è il campo title o name, altrimenti il primo testo', () => {
    expect(titleKey(card)).toBe('title')
    expect(titleKey(card.filter((field) => field.key !== 'title'))).toBe('name')
    expect(titleKey(link)).toBe('label')
    expect(titleKey(numbers)).toBeUndefined()
  })

  it('legge il testo dell’elemento, anche in una lista di valori', () => {
    expect(titleText(link, { label: ' Contact ', url: '/contact' })).toBe('Contact')
    expect(titleText(link, 'Contact')).toBe('Contact')
    expect(titleText(link, {})).toBe('')
    expect(titleText(numbers, { order: 1 })).toBe('')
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

import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { languages } from '../test/fixtures/sections.ts'
import { describeObject } from './fields.ts'
import { imageSchema } from './image.ts'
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
    expect([mixed, partial, numbers].map((item) => titleKeys(item, languages))).toEqual([
      ['title.it', 'title.size'],
      ['title.en'],
      [],
    ])
    expect(titleKeys(place, null)).toEqual(['icon', 'title.en', 'title.it'])
  })
})

describe('il testo che sta dentro un elemento', () => {
  const photo = z.strictObject({ kind: z.literal('photo'), src: imageSchema(), alt: z.string() })
  const video = z.strictObject({ kind: z.literal('video'), alt: z.string().optional(), title: z.string() })
  const media = z.discriminatedUnion('kind', [photo, video])
  const both = z.strictObject({ en: z.string(), it: z.string() })
  const block = describeObject(
    z.strictObject({
      wide: z.boolean(),
      shot: z.strictObject({ media, credit: both }),
      gallery: z.array(z.strictObject({ caption: z.string() })),
      pair: z.tuple([z.string(), z.string()]),
      note: z.string().optional(),
    }),
  )

  it('viene dopo i campi diretti, e liste e sequenze restano fuori', () => {
    expect(titleKeys(block, languages)).toEqual(['note', 'shot.credit.it', 'shot.media.kind'])
    const lists = { gallery: [{ caption: 'First' }], pair: ['One', 'Two'] }
    const shot = { media: { kind: 'photo', src: '/a.jpg', alt: ' A dog ' }, credit: { it: '', en: 'Me' } }
    expect(titleText(block, { ...lists, shot, note: 'Note' }, languages)).toBe('Note')
    expect(titleText(block, { ...lists, shot, note: ' ' }, languages)).toBe('A dog')
    expect(titleText(block, { ...lists, shot: { ...shot, credit: { it: 'Io', en: '' } } }, languages)).toBe('Io')
    expect(titleText(block, lists, languages)).toBe('')
  })

  it('di un campo a più tipi è quello del tipo scelto', () => {
    const cover = describeObject(z.strictObject({ media: media.optional() }))
    const title = (value: unknown) => titleText(cover, { media: value }, null)
    expect(title({ kind: 'video', alt: 'Alt', title: 'Title' })).toBe('Title')
    expect(title({ kind: 'photo', src: '/a.jpg', alt: 'Alt', title: 'not a field of a photo' })).toBe('Alt')
    expect([title(undefined), title('/a.jpg'), title({ kind: 'gone', alt: 'Alt' })]).toEqual(['', '', ''])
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

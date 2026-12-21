import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { heroSchema } from '../test/fixtures/sections.ts'
import { describeField, describeObject } from './fields.ts'
import { errorsByControl, formDataToValues } from './form-values.ts'

describe('formDataToValues', () => {
  it('ricostruisce l’oggetto in ordine di indice, tralasciando i facoltativi vuoti', () => {
    const data = new FormData()
    data.set('content.title', 'Title')
    data.set('content.eyebrow', '')
    data.set('content.buttons.1.label', 'Second')
    data.set('content.buttons.1.url', '/b')
    data.set('content.buttons.0.label', 'First')
    data.set('content.buttons.0.url', '/a')
    data.set('content.image.src', '')
    data.set('content.tags.0.value', 'news')
    data.set('content.tags.1', 'broken')
    data.set('sha', 'ignored')
    data.set('content.upload', new Blob(['x']))
    expect(formDataToValues(describeObject(heroSchema), data)).toEqual({
      section: 'hero',
      title: 'Title',
      buttons: [
        { label: 'First', url: '/a' },
        { label: 'Second', url: '/b' },
      ],
      tags: ['news', undefined],
    })
  })

  it('tiene un gruppo facoltativo con del testo e dà una lista vuota senza elementi', () => {
    const data = new FormData()
    data.set('content.image.src', '/hero.jpg')
    data.set('content.buttons', 'not-a-list')
    expect(formDataToValues(describeObject(heroSchema), data)).toEqual({
      section: 'hero',
      image: { src: '/hero.jpg' },
      buttons: [],
      tags: [],
    })
  })

  it('un sì/no spuntato è true, uno non spuntato false', () => {
    const fields = [describeField('draft', z.boolean()), describeField('pubDate', z.coerce.date())]
    const data = new FormData()
    data.set('content.pubDate', '2026-02-01')
    expect(formDataToValues(fields, data)).toEqual({ draft: false, pubDate: '2026-02-01' })
    data.set('content.draft', 'true')
    expect(formDataToValues(fields, data)).toEqual({ draft: true, pubDate: '2026-02-01' })
  })

  it('lo stesso schema rifiuta lato server un collegamento javascript:', () => {
    const result = heroSchema.safeParse({
      section: 'hero',
      title: 'Title',
      buttons: [{ label: 'X', url: 'javascript:alert(1)' }],
    })
    expect(result.success).toBe(false)
  })
})

describe('formDataToValues, i numeri', () => {
  it('un numero scritto diventa un numero, e uno vuoto manca', () => {
    const fields = describeObject(
      z.strictObject({ order: z.number().int(), rating: z.number().optional(), price: z.number() }),
    )
    const data = new FormData()
    data.set('content.order', '3')
    data.set('content.rating', ' ')
    data.set('content.price', 'abc')
    expect(formDataToValues(fields, data)).toEqual({ order: 3, price: 'abc' })
  })
})

describe('formDataToValues, le scelte multiple', () => {
  it('prende le opzioni segnate in ordine di indice, e nessuna è una lista vuota', () => {
    const fields = describeObject(z.strictObject({ tags: z.array(z.enum(['news', 'guide', 'case'])) }))
    const data = new FormData()
    expect(formDataToValues(fields, data)).toEqual({ tags: [] })
    data.set('content.tags.1', 'news')
    data.set('content.tags.0', 'case')
    expect(formDataToValues(fields, data)).toEqual({ tags: ['case', 'news'] })
  })
})

describe('errorsByControl', () => {
  it('porta l’errore di una lista di valori sul suo campo, e lascia gli altri dove sono', () => {
    const fields = describeObject(
      z.strictObject({
        title: z.string(),
        phones: z.array(z.string()),
        cards: z.array(z.strictObject({ name: z.string(), notes: z.array(z.string()) })),
        footer: z.strictObject({ lines: z.array(z.string()) }),
      }),
    )
    const names = [
      'content.title',
      'content.phones',
      'content.phones.1',
      'content.cards.0.name',
      'content.cards.0.notes.2',
      'content.cards.0',
      'content.footer.lines.3',
      'content',
    ]
    const errors = Object.fromEntries(names.map((name) => [name, name]))
    expect(Object.keys(errorsByControl(fields, errors))).toEqual([
      'content.title',
      'content.phones',
      'content.phones.1.value',
      'content.cards.0.name',
      'content.cards.0.notes.2.value',
      'content.cards.0',
      'content.footer.lines.3.value',
      'content',
    ])
  })
})

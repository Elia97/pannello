import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { heroSchema } from '../test/fixtures/sections.ts'
import { errorsByControl } from './control-errors.ts'
import { describeField, describeObject } from './fields.ts'
import { formDataToValues, withDefaults } from './form-values.ts'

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

describe('le sequenze fisse', () => {
  const link = z.strictObject({ label: z.string().optional(), blank: z.boolean().default(true) })
  const fields = describeObject(
    z.strictObject({
      lines: z.tuple([z.string(), z.number()]),
      links: z.tuple([link, link]).optional(),
      rows: z.array(z.tuple([z.string(), z.string()])),
    }),
  )

  it('diventano una lista lunga quanto lo schema, e una facoltativa vuota manca', () => {
    const data = new FormData()
    data.set('content.lines.1', '2')
    data.set('content.lines.0', '')
    data.set('content.links.0.blank', 'true')
    data.set('content.rows.0.value.1', 'B')
    data.set('content.rows.0.value.0', 'A')
    expect(formDataToValues(fields, data)).toEqual({ lines: ['', 2], rows: [['A', 'B']] })
    data.set('content.links.1.label', 'Two')
    expect(formDataToValues(fields, data).links).toEqual([{ blank: true }, { label: 'Two', blank: false }])
    expect(formDataToValues(fields, new FormData())).toEqual({ lines: [undefined, undefined], rows: [] })
  })

  it('si aprono con i default dei loro elementi, anche se nel file sono più corte', () => {
    expect(withDefaults(fields, { links: [{ label: 'One' }] })).toEqual({
      lines: [undefined, undefined],
      links: [{ label: 'One', blank: true }, { blank: true }],
    })
    expect(withDefaults(fields, { lines: 'broken' })).toEqual({ lines: 'broken' })
  })

  it('l’errore di un elemento resta sul suo campo, anche in una lista', () => {
    const errors = { 'content.lines.1': 'a', 'content.links.0.label': 'b', 'content.rows.2.1': 'c' }
    expect(Object.keys(errorsByControl(fields, {}, errors))).toEqual([
      'content.lines.1',
      'content.links.0.label',
      'content.rows.2.value.1',
    ])
  })
})

describe('un testo o una lista di testi', () => {
  const value = z.union([z.string(), z.array(z.string())])
  const fields = describeObject(z.strictObject({ value, notes: value.optional(), rows: z.array(value) }))

  it('una riga è un testo, più righe una lista, e le righe vuote non contano', () => {
    const data = new FormData()
    data.set('content.value', '\r\n.308 Win\r\n  \r\n')
    data.set('content.notes', '\r\n')
    data.set('content.rows.0.value', 'One\r\n\r\nTwo')
    expect(formDataToValues(fields, data)).toEqual({ value: '.308 Win', rows: [['One', 'Two']] })
  })

  it('l’errore di una voce della lista sta sul campo, che è uno solo', () => {
    expect(errorsByControl(fields, {}, { 'content.value.1': 'a', 'content.rows.2.0': 'b' })).toEqual({
      'content.value': 'a',
      'content.rows.2.value': 'b',
    })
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
    expect(Object.keys(errorsByControl(fields, {}, errors))).toEqual([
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

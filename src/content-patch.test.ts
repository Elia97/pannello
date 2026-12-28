import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { patchValues } from './content-patch.ts'
import { describeObject } from './fields.ts'
import { messages } from './messages.ts'

const media = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('photo'), src: z.string(), alt: z.string().optional() }),
  z.strictObject({ kind: z.literal('video'), src: z.string(), title: z.string() }),
])

const fields = describeObject(
  z.strictObject({
    title: z.string().min(1),
    summary: z.string().optional(),
    day: z.coerce.date(),
    until: z.coerce.date().optional(),
    draft: z.boolean().default(false),
    seo: z.strictObject({ title: z.string(), noindex: z.boolean().optional() }).optional(),
    cover: media.optional(),
    tags: z.array(z.string()).default([]),
    days: z.array(z.coerce.date()).optional(),
    blocks: z.array(media).optional(),
    cta: z
      .strictObject({ label: z.string(), style: z.string().optional() })
      .default({ label: 'Scrivici', style: 'primary' }),
    price: z.coerce.number().optional(),
    range: z.tuple([z.coerce.date(), z.coerce.date()]).optional(),
  }),
)

const written = {
  title: 'Uno',
  summary: 'Testo',
  day: '2026-12-28',
  draft: true,
  seo: { title: 'SEO', noindex: true },
  cover: { kind: 'photo', src: '/a.jpg', alt: 'Una foto' },
  tags: ['a', 'b'],
}

function patch(sent: Record<string, unknown>, from: Record<string, unknown> = written) {
  const { values, errors } = patchValues(fields, from, sent)
  return { values, errors }
}

describe('patchValues', () => {
  it('una chiave assente resta com’è, anche dentro un oggetto', () => {
    expect(patch({})).toEqual({ values: written, errors: {} })
    expect(patch({ title: 'Due', seo: { title: 'Nuovo' } })).toEqual({
      values: { ...written, title: 'Due', seo: { title: 'Nuovo', noindex: true } },
      errors: {},
    })
  })

  it('un oggetto non ancora scritto parte dal suo default', () => {
    expect(patch({ cta: { label: 'Chiama' } }).values.cta).toEqual({ label: 'Chiama', style: 'primary' })
    expect(patch({ cta: { style: null } })).toMatchObject({ values: { cta: { label: 'Scrivici' } }, errors: {} })
  })

  it('un elenco si sostituisce intero', () => {
    expect(patch({ tags: ['c'] }).values.tags).toEqual(['c'])
  })

  it('un blocco tiene i suoi campi finché il tipo non cambia', () => {
    const cover = (sent: unknown) => patch({ cover: sent }).values.cover
    expect(cover({ alt: 'Altra' })).toEqual({ kind: 'photo', src: '/a.jpg', alt: 'Altra' })
    expect(cover({ kind: 'photo', src: '/b.jpg' })).toEqual({ kind: 'photo', src: '/b.jpg', alt: 'Una foto' })
    expect(cover({ kind: 'video', src: '/v.mp4' })).toEqual({ kind: 'video', src: '/v.mp4' })
  })

  it('null toglie un campo facoltativo o con un default, a ogni profondità', () => {
    const { values, errors } = patch({ summary: null, draft: null, seo: { noindex: null }, cover: null })
    expect(errors).toEqual({})
    expect(values).toEqual({ title: 'Uno', day: '2026-12-28', seo: { title: 'SEO' }, tags: ['a', 'b'] })
    expect(patch({ blocks: [{ kind: 'photo', src: '/a.jpg', alt: null }] })).toMatchObject({
      values: { blocks: [{ kind: 'photo', src: '/a.jpg' }] },
      errors: {},
    })
  })
})

describe('patchValues e ciò che non va', () => {
  it('null su un campo obbligatorio è un errore, date ed elementi di un elenco compresi', () => {
    const sent = {
      day: null,
      seo: { title: null },
      cover: { kind: null },
      tags: ['a', null],
      days: [null],
      blocks: [{ kind: 'photo', src: null }],
      range: ['2026-12-28', null],
    }
    expect(Object.keys(patch(sent).errors)).toEqual([
      'content.day',
      'content.seo.title',
      'content.cover.kind',
      'content.tags.1',
      'content.days.0',
      'content.blocks.0.src',
      'content.range.1',
    ])
    expect(patch(sent).errors['content.day']).toBe(messages.required)
  })

  it('una data è un giorno scritto, e una già nel file non si ricontrolla', () => {
    for (const day of [5, true, '5', 'domani', '2026-02-31', '2026-13-01', '2026-12-28 (ciao)']) {
      expect(patch({ day }).errors).toEqual({ 'content.day': messages.notDate })
    }
    expect(patch({ days: ['2026-12-28', 0], range: ['x', '2026-12-28'] }).errors).toEqual({
      'content.days.1': messages.notDate,
      'content.range.0': messages.notDate,
    })
    expect(patch({ until: '2026-12-28T10:00:00Z' }).errors).toEqual({})
    expect(patch({ title: 'Due' }, { ...written, day: 'Dec 28 2026' }).errors).toEqual({})
  })

  it('un numero è un numero, anche dove lo schema lo converte', () => {
    for (const price of [true, [], '5']) {
      expect(patch({ price }).errors).toEqual({ 'content.price': messages.notNumber })
    }
    expect(patch({ price: 0 }).errors).toEqual({})
  })
})

describe('patchValues e la forma dei valori', () => {
  it('toglie ciò che nel file lo schema non conosce, e rifiuta ciò che arriva sconosciuto', () => {
    const old = JSON.parse(
      '{"title": "Uno", "day": "2026-12-28", "old": 1, "__proto__": {}, "seo": {"title": "SEO", "old": 1}, "summary": null, "blocks": [{"kind": "photo", "src": "/a.jpg", "old": 1}]}',
    )
    const kept = {
      title: 'Uno',
      day: '2026-12-28',
      seo: { title: 'SEO' },
      blocks: [{ kind: 'photo', src: '/a.jpg' }],
    }
    expect(patch({}, old)).toEqual({ values: kept, errors: {} })
    expect(Object.hasOwn(patch({}, old).values, '__proto__')).toBe(false)
    const { errors } = patch(JSON.parse('{"subtitel": null, "seo": {"x": 1, "__proto__": {}}}'))
    const unknown = messages.unknownField
    expect(errors).toEqual(
      Object.fromEntries(['subtitel', 'seo.x', 'seo.__proto__'].map((key) => [`content.${key}`, unknown])),
    )
  })

  it('un valore della forma sbagliata passa com’è, e lo rifiuta lo schema', () => {
    expect(patch({ seo: 'x', cover: ['y'], tags: 'z', title: { a: 1 } })).toMatchObject({
      values: { seo: 'x', cover: ['y'], tags: 'z', title: { a: 1 } },
      errors: {},
    })
  })
})

import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { heroSchema } from '../test/fixtures/sections.ts'
import { describeField, describeObject } from './fields.ts'

describe('describeObject', () => {
  it('ricava dallo schema campi, etichette e vincoli', () => {
    const fields = describeObject(heroSchema)
    expect(fields.map((field) => [field.key, field.kind, field.label, field.required])).toEqual([
      ['section', 'fixed', 'section', true],
      ['eyebrow', 'text', 'Eyebrow', false],
      ['title', 'text', 'Title', true],
      ['subtitle', 'textarea', 'Subtitle', false],
      ['align', 'choice', 'Alignment', false],
      ['image', 'group', 'Background', false],
      ['buttons', 'list', 'Buttons', true],
      ['tags', 'list', 'tags', false],
    ])
    expect(fields.find((field) => field.key === 'title')).toMatchObject({ minLength: 1, maxLength: 80 })
    expect(fields.find((field) => field.key === 'align')).toMatchObject({ options: ['start', 'center'] })
    expect(fields.find((field) => field.key === 'image')).toMatchObject({
      fields: [{ key: 'src', kind: 'image', label: 'Immagine', required: true }],
    })
    expect(fields.find((field) => field.key === 'buttons')).toMatchObject({
      max: 2,
      item: [
        { key: 'label', kind: 'text', label: 'Button text' },
        { key: 'url', kind: 'text', label: 'Link', hint: 'A site path, an anchor or a full URL' },
      ],
    })
    expect(fields.find((field) => field.key === 'tags')).toMatchObject({ item: [{ key: 'value', kind: 'text' }] })
    expect(fields.find((field) => field.key === 'tags')).not.toHaveProperty('max')
  })

  it('una data e un sì/no, come li scrive gen:collection per un documento', () => {
    expect(describeField('pubDate', z.coerce.date().meta({ label: 'Published on' }))).toEqual({
      key: 'pubDate',
      label: 'Published on',
      required: true,
      kind: 'date',
    })
    expect(describeField('draft', z.boolean().default(false))).toMatchObject({ kind: 'toggle', required: true })
  })
})

describe('describeField, le liste', () => {
  it('una lista di opzioni è una scelta multipla, con il suo massimo', () => {
    const tags = z.array(z.enum(['news', 'guide'])).meta({ label: 'Tags' })
    expect(describeField('tags', tags)).toEqual({
      key: 'tags',
      label: 'Tags',
      required: true,
      kind: 'choices',
      options: ['news', 'guide'],
    })
    expect(describeField('tags', tags.max(1).optional())).toMatchObject({ kind: 'choices', max: 1, required: false })
  })

  it('i nomi delle opzioni stanno sul campo o sull’enum della lista, e vincono quelli del campo', () => {
    const tag = z.enum(['news', 'guide']).meta({ options: { news: 'News item' } })
    const names = (field: z.ZodType) => describeField('tags', field)
    expect(names(tag.optional())).toMatchObject({ kind: 'choice', names: new Map([['news', 'News item']]) })
    expect(names(z.array(tag))).toMatchObject({ kind: 'choices', names: new Map([['news', 'News item']]) })
    expect(names(z.array(tag).meta({ options: { guide: 'How-to' } }))).toMatchObject({
      names: new Map([['guide', 'How-to']]),
    })
  })

  it('un nome per un’opzione che lo schema non ha è un errore con il percorso', () => {
    const works = z.strictObject({ day: z.enum(['Monday']).meta({ options: { monday: 'First day' } }) })
    expect(() => describeObject(works, 'works')).toThrow('unknown option "monday" named at "works.day"')
  })

  it('in una lista di valori il campo prende l’etichetta sua, o quella della lista', () => {
    const labelled = z.array(z.string().meta({ label: 'Phone' })).meta({ label: 'Phones' })
    expect(describeField('phones', labelled)).toMatchObject({ item: [{ key: 'value', label: 'Phone' }] })
    expect(describeField('phones', z.array(z.string()).meta({ label: 'Phones' }))).toMatchObject({
      item: [{ key: 'value', label: 'Phones' }],
    })
  })
})

describe('describeField, le sequenze fisse', () => {
  it('un campo per posizione, con l’etichetta dell’elemento o il suo numero', () => {
    const lines = z.tuple([z.string().min(1).meta({ label: 'First line' }), z.number()]).meta({ label: 'Headline' })
    expect(describeField('headline', lines)).toEqual({
      key: 'headline',
      label: 'Headline',
      required: true,
      kind: 'sequence',
      fields: [
        { key: '0', label: 'First line', required: true, kind: 'text', minLength: 1 },
        { key: '1', label: '2', required: true, kind: 'number', integer: false },
      ],
    })
  })

  it('si ferma su una coda aperta e su un elemento che può mancare, con il percorso', () => {
    const open = z.tuple([z.string()], z.string())
    expect(() => describeField('lines', open, 'hero.lines')).toThrow('unsupported schema type "tuple" at "hero.lines"')
    for (const element of [z.string().optional(), z.string().default('x')])
      expect(() => describeField('lines', z.tuple([z.string(), element]))).toThrow('optional element at "lines.1"')
    expect(() => describeField('lines', z.tuple([z.bigint()]))).toThrow('at "lines.0"')
  })
})

describe('describeField, un testo o una lista di testi', () => {
  const [text, list] = [z.string(), z.array(z.string())]

  it('è un campo solo, in qualunque ordine, con l’aiuto davanti a quello dello schema', () => {
    const field = { key: 'value', label: 'Value', required: true, kind: 'lines' }
    const hint = 'Se sono più voci, scrivine una per riga.'
    expect(describeField('value', z.union([text, list]).meta({ label: 'Value' }))).toEqual({ ...field, hint })
    const hinted = z.union([list, text]).meta({ label: 'Value', hint: 'Like .308 Win' })
    expect(describeField('value', hinted)).toEqual({ ...field, hint: `${hint} Like .308 Win` })
  })

  it('si ferma su ogni altra unione, con il percorso', () => {
    const others = [
      z.union([text, z.number()]),
      z.union([text, z.array(z.number())]),
      z.union([list, z.number()]),
      z.union([text, list, z.number()]),
      z.union([text, z.array(z.url())]),
    ]
    for (const value of others)
      expect(() => describeObject(z.strictObject({ specs: z.array(z.strictObject({ value })) }))).toThrow(
        'unsupported schema type "union" at "specs.value"',
      )
  })
})

describe('describeField, i numeri', () => {
  it('un numero con i limiti dello schema, intero o no', () => {
    expect(describeField('order', z.number().int().min(0).meta({ label: 'Position' }))).toEqual({
      key: 'order',
      label: 'Position',
      required: true,
      kind: 'number',
      integer: true,
      min: 0,
    })
    expect(describeField('rating', z.number().min(1).max(5).optional())).toMatchObject({
      kind: 'number',
      integer: false,
      min: 1,
      max: 5,
      required: false,
    })
    expect(describeField('count', z.int())).toEqual({
      key: 'count',
      label: 'count',
      required: true,
      kind: 'number',
      integer: true,
    })
    expect(describeField('price', z.coerce.number())).not.toHaveProperty('min')
  })
})

describe('describeField, i formati e i tipi non gestiti', () => {
  it('i formati di stringa di Zod 4 sono testi, con il tipo d’input dove c’è', () => {
    expect(describeField('site', z.url({ protocol: /^https?$/ }).meta({ label: 'Address' }))).toEqual({
      key: 'site',
      label: 'Address',
      required: true,
      kind: 'text',
      inputType: 'url',
    })
    expect(describeField('mail', z.email().max(40))).toMatchObject({ kind: 'text', inputType: 'email', maxLength: 40 })
    expect(describeField('phone', z.e164().optional())).toMatchObject({ kind: 'text', inputType: 'tel' })
    expect(describeField('id', z.uuid())).toEqual({ key: 'id', label: 'id', required: true, kind: 'text' })
    expect(describeField('day', z.iso.date())).toMatchObject({ kind: 'date' })
    expect(describeField('note', z.email().meta({ widget: 'textarea' }))).not.toHaveProperty('inputType')
  })

  it('si ferma su un tipo che il pannello non sa rendere, con il percorso intero', () => {
    expect(() => describeField('count', z.bigint())).toThrow('unsupported schema type "bigint" at "count"')
    const nested = z.strictObject({
      results: z.array(z.strictObject({ link: z.strictObject({ size: z.bigint() }) })),
    })
    expect(() => describeObject(nested, 'works')).toThrow('at "works.results.link.size"')
    expect(() => describeObject(z.strictObject({ ids: z.array(z.bigint()) }))).toThrow('at "ids"')
  })
})

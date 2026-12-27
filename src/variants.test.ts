import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { mediaSchema, STORY, storySchema, VIDEO } from '../test/fixtures/stories.ts'
import { submit } from '../test/submit.ts'
import { errorsByControl } from './control-errors.ts'
import { readEntry } from './entry-document.ts'
import { markFields, readMarks } from './field-marks.ts'
import { describeField, describeObject, type Field } from './fields.ts'
import { formDataToValues, withDefaults } from './form-values.ts'
import { validateContent } from './validation.ts'
import { chosenVariant, itemType, itemTypes, typeFields } from './variants.ts'

const fields = describeObject(storySchema)
const hero = { type: 'hero', heading: 'Day', wide: true }

function errorsOf(blocks: unknown[], rest: Record<string, unknown> = {}) {
  const values = formDataToValues(fields, submit({ title: 'T', ...rest, blocks }))
  const validation = validateContent(storySchema, values)
  return validation.success ? {} : errorsByControl(fields, values, validation.errors)
}

function blocksField(): Extract<Field, { kind: 'list' }> {
  const field = fields.find(({ key }) => key === 'blocks')
  if (field?.kind !== 'list') throw new Error('not a list')
  return field
}

describe('describeField, le unioni', () => {
  it('un campo che è di un tipo fra più ha i campi di ognuno, con il nome e l’aiuto', () => {
    expect(describeField('cover', mediaSchema.meta({ label: 'Cover' }).optional())).toMatchObject({
      key: 'cover',
      label: 'Cover',
      required: false,
      kind: 'union',
      discriminator: 'kind',
      variants: [
        { value: 'photo', label: 'Photo', fields: [{ key: 'kind' }, { key: 'src', kind: 'image' }, { key: 'alt' }] },
        {
          value: 'video',
          label: 'Video',
          hint: 'Upright videos only',
          fields: [{ key: 'kind' }, { key: 'src' }, {}, {}],
        },
      ],
    })
  })

  it('una lista di blocchi ha un tipo per opzione, e senza un nome mostra il valore', () => {
    const { item } = blocksField()
    expect(item).toMatchObject({
      discriminator: 'type',
      variants: [
        { value: 'hero', label: 'Hero' },
        { value: 'text', label: 'text' },
        { value: 'gallery', label: 'Gallery', fields: [{}, { kind: 'list', item: { discriminator: 'kind' } }] },
      ],
    })
    expect(itemTypes(item)[0]).not.toHaveProperty('hint')
    expect(itemTypes([describeField('value', z.string())])).toMatchObject([{ fields: [{ key: 'value' }] }])
  })

  it('si ferma su un’opzione che non sa distinguere, con il percorso', () => {
    const plain = z.strictObject({ type: z.literal('plain') })
    const either = z.strictObject({ type: z.literal(['a', 'b']) })
    const numbered = z.strictObject({ type: z.literal(1) })
    const nested = z.discriminatedUnion('type', [z.strictObject({ type: z.literal('inner') })])
    for (const option of [either, numbered, nested]) {
      const works = z.strictObject({ blocks: z.array(z.discriminatedUnion('type', [plain, option])) })
      expect(() => describeObject(works, 'works')).toThrow(
        'option 2 at "works.blocks" is not an object with one text as "type"',
      )
    }
  })

  it('un tipo che il pannello non rende porta nel percorso anche quello del blocco', () => {
    const block = z.strictObject({ type: z.literal('plain'), count: z.bigint() })
    const works = z.strictObject({ blocks: z.array(z.discriminatedUnion('type', [block])) })
    expect(() => describeObject(works, 'works')).toThrow('at "works.blocks.plain.count"')
  })
})

describe('leggere un modulo con i blocchi', () => {
  it('di ogni elemento prende solo i campi del suo tipo, anche in un’unione dentro l’altra', () => {
    const blocks = [
      { ...hero, body: 'not a field of a hero', cover: { kind: 'photo', src: '/a.jpg', alt: 'A', title: 'no' } },
      { type: 'gallery', items: [{ kind: 'video', src: VIDEO, title: 'Dog', alt: '' }] },
    ]
    expect(formDataToValues(fields, submit({ title: 'T', blocks }))).toEqual({
      title: 'T',
      blocks: [
        { ...hero, cover: { kind: 'photo', src: '/a.jpg', alt: 'A' } },
        { type: 'gallery', items: [{ kind: 'video', src: VIDEO, title: 'Dog' }] },
      ],
    })
  })

  it('senza un tipo scelto un campo manca, e la lista resta vuota', () => {
    const data = submit({ title: 'T', cover: { kind: '', src: '/a.jpg', alt: 'A' } })
    expect(formDataToValues(fields, data)).toEqual({ title: 'T', blocks: [] })
  })
})

describe('aprire un modulo con i blocchi', () => {
  it('ogni elemento prende i default del suo tipo, e un campo senza tipo resta vuoto', () => {
    const { blocks, cover } = withDefaults(fields, { blocks: [{ type: 'hero' }, { type: 'text' }, 'broken'] })
    expect(blocks).toEqual([{ type: 'hero', wide: true }, { type: 'text', items: [] }, 'broken'])
    expect(cover).toBeUndefined()
  })

  it('il campo singolo mostra i campi del tipo scelto senza il tipo, che si sceglie nel menu', () => {
    const cover = fields.find(({ key }) => key === 'cover')
    if (cover?.kind !== 'union') throw new Error('not a union')
    const keys = (value: unknown) => typeFields(cover, chosenVariant(cover, value)).map(({ key }) => key)
    expect(keys({ kind: 'video' })).toEqual(['src', 'title', 'alt'])
    expect([keys(undefined), keys(null), keys({ kind: '' })]).toEqual([[], [], []])
  })

  it('un contenuto senza il suo tipo resta nel modulo come sconosciuto, da solo e in una lista', () => {
    const cover = fields.find(({ key }) => key === 'cover')
    if (cover?.kind !== 'union') throw new Error('not a union')
    for (const untyped of [{ src: '/a.jpg', alt: 'A' }, '/a.jpg']) {
      expect(chosenVariant(cover, untyped)).toMatchObject({ value: '?' })
      expect(itemType(blocksField().item, untyped).fields).toMatchObject([{ kind: 'fixed', value: '?' }])
    }
    expect(errorsOf([hero], { cover: { kind: '?' } })).toHaveProperty('content.cover.kind')
  })

  it('un tipo che lo schema non ha più resta nel modulo, e ferma il salvataggio', () => {
    const { item } = blocksField()
    const gone = itemType(item, { type: 'quote', body: 'Text' })
    expect(gone).toMatchObject({ label: 'quote', fields: [{ key: 'type', kind: 'fixed', value: 'quote' }] })
    const message = 'Sul sito questo tipo non c’è più: toglilo, o mettine un altro al suo posto.'
    expect(errorsOf([hero, { type: 'quote' }, { type: '' }])).toEqual({
      'content.blocks.1': message,
      'content.blocks.2': message,
    })
    expect(errorsOf([hero], { cover: { kind: 'audio' } })).toEqual({ 'content.cover.kind': message })
  })
})

describe('gli errori nei blocchi', () => {
  it('cadono sul campo del blocco che li ha, con i campi del suo tipo', () => {
    const text = { type: 'text', items: [{ value: 'One' }, { value: '' }], body: '' }
    const gallery = { type: 'gallery', items: [{ kind: 'photo', src: '/a.jpg', alt: '' }] }
    expect(Object.keys(errorsOf([{ ...hero, heading: '' }, text, gallery]))).toEqual([
      'content.blocks.0.heading',
      'content.blocks.1.items.1.value',
      'content.blocks.1.body',
      'content.blocks.2.items.0.alt',
    ])
    expect(Object.keys(errorsOf([hero], { cover: { kind: 'video', src: VIDEO } }))).toEqual(['content.cover.title'])
  })

  it('quello di un campo senza tipo sta sul menu del tipo, e con un tipo sull’intero campo', () => {
    const required = z.strictObject({
      cover: mediaSchema.refine((media) => media.kind === 'photo', 'A photo, please.'),
      pair: z.tuple([mediaSchema]),
    })
    const own = describeObject(required)
    const errors = (cover: Record<string, unknown>) => {
      const values = formDataToValues(own, submit({ cover }))
      const validation = validateContent(required, values)
      return validation.success ? {} : errorsByControl(own, values, validation.errors)
    }
    expect(errors({ kind: '' })).toEqual({
      'content.cover.kind': 'Campo obbligatorio.',
      'content.pair.0.kind': 'Campo obbligatorio.',
    })
    expect(errors({ kind: 'video', src: VIDEO, title: 'Dog' })).toMatchObject({ 'content.cover': 'A photo, please.' })
  })

  it('quello dell’intera lista resta sulla lista, e quello di un blocco sul blocco', () => {
    expect(errorsOf([hero, hero])).toEqual({ 'content.blocks': 'Exactly one hero.' })
    const photo = { kind: 'photo', src: '/a.jpg', alt: 'A' }
    expect(errorsOf([hero, { type: 'gallery', items: [photo, photo] }])).toEqual({
      'content.blocks.1': 'One item or three.',
    })
  })
})

describe('i testi dei blocchi nel canvas', () => {
  it('portano il nome del campo del loro blocco, e il tipo non si marca', () => {
    type Marked = Record<string, unknown>
    const marked = markFields(fields, readEntry(STORY, 'yaml').values)
    const [first, second, third] = marked.blocks as [Marked, Marked, Marked]
    const cover = marked.cover as Marked
    const names = (value: unknown) => readMarks(String(value)).names
    expect(names(first.heading)).toEqual(['content.blocks.0.heading'])
    expect((second.items as string[]).flatMap(names)).toEqual([
      'content.blocks.1.items.0.value',
      'content.blocks.1.items.1.value',
    ])
    expect(names((third.items as { title: string }[])[1]?.title)).toEqual(['content.blocks.2.items.1.title'])
    expect(names(cover.alt)).toEqual(['content.cover.alt'])
    expect([first.type, cover.kind, cover.src]).toEqual(['hero', 'photo', '/launch.jpg'])
  })
})

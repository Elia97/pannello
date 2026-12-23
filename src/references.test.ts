import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { productSchema, reference, site } from '../test/fixtures/references.ts'
import { languages } from '../test/fixtures/sections.ts'
import { definePanelCollections, referenceTo, unlocalizedId } from './collections.ts'
import { referenceChoices } from './field-attributes.ts'
import { describeField, describeObject } from './fields.ts'
import { fillReferences, referenceErrors } from './references.ts'

describe('describeField, i riferimenti', () => {
  it('ricava la raccolta da reference(), da solo o in una lista con i suoi limiti', () => {
    expect(describeField('category', reference('categories').meta({ label: 'Category' }).optional())).toEqual({
      key: 'category',
      label: 'Category',
      required: false,
      kind: 'reference',
      collection: 'categories',
      entries: [],
    })
    expect(describeField('partners', z.array(reference('partners')).min(1).max(2))).toMatchObject({
      kind: 'references',
      collection: 'partners',
      min: 1,
      max: 2,
    })
  })

  it('un’altra trasformazione resta un tipo che il pannello non rende', () => {
    const text = z.union([z.string(), z.number()]).transform(String)
    const lookup = z.union([z.string(), z.object({ collection: z.string() })]).transform(() => undefined)
    for (const schema of [text, lookup, z.string().transform((value) => value.length)]) {
      expect(() => describeField('size', schema)).toThrow('unsupported schema type "pipe" at "size"')
    }
  })

  it('una raccolta che il registro non ha ferma il caricamento, con il percorso e il nome', () => {
    const define = (schema: z.ZodObject) => () =>
      definePanelCollections({ works: { title: 'Works', folder: 'c/works', format: 'yaml', schema } })
    expect(define(z.strictObject({ by: reference('people') }))).toThrow('unknown collection "people" at "works.by"')
    const nested = z.strictObject({
      parts: z.array(z.strictObject({ maker: z.strictObject({ by: z.array(reference('people')) }) })),
    })
    expect(define(nested)).toThrow('unknown collection "people" at "works.parts.maker.by"')
  })
})

describe('gli id nelle lingue', () => {
  it('fuori dalla lingua di default hanno davanti la cartella', () => {
    expect(referenceTo('rifles', 'it', languages)).toBe('rifles')
    expect(referenceTo('rifles', 'en', languages)).toBe('en/rifles')
    expect(referenceTo('rifles', undefined, null)).toBe('rifles')
    expect(unlocalizedId('en/rifles', languages)).toBe('rifles')
    expect(unlocalizedId('fr/rifles', languages)).toBe('fr/rifles')
    expect(unlocalizedId('rifles', languages)).toBe('rifles')
    expect(unlocalizedId('en/rifles', null)).toBe('en/rifles')
  })
})

describe('fillReferences', () => {
  it('dà le voci della lingua, con il titolo o l’indirizzo', async () => {
    const { source } = site()
    const [, category, accessories] = await fillReferences(source, describeObject(productSchema), 'en')
    expect(category).toMatchObject({ entries: [{ id: 'en/rifles', title: 'Rifles' }] })
    expect(accessories).toMatchObject({
      entries: [
        { id: 'en/bipod', title: 'Bipod' },
        { id: 'en/scope', title: 'Scope' },
      ],
    })
    const [, , italian] = await fillReferences(source, describeObject(productSchema), 'it')
    expect(italian).toMatchObject({ entries: expect.arrayContaining([{ id: 'case', title: 'case' }]) })
  })

  it('aggiunge le voci che il file cita e non ci sono più, da mostrare solo dove sono scelte', async () => {
    const { source } = site()
    const written = { accessories: ['gone', 'scope'] }
    const fields = await fillReferences(source, describeObject(productSchema), 'it', written)
    const accessories = fields.find((field) => field.key === 'accessories')
    if (accessories?.kind !== 'references') throw new Error('not a list of references')
    const labels = (current: unknown[]) => referenceChoices(accessories.entries, current).map(({ label }) => label)
    expect(labels(['gone', 'scope'])).toEqual(['Bipiede', 'Ottica', 'case', 'gone (non c’è più)'])
    expect(labels(['scope'])).toEqual(['Bipiede', 'Ottica', 'case'])
  })

  it('arriva ai riferimenti dentro gruppi, liste e sequenze, e una raccolta sconosciuta lo ferma', async () => {
    const { source } = site()
    const by = reference('categories')
    const schema = z.strictObject({
      group: z.strictObject({ by }),
      rows: z.array(z.strictObject({ by })),
      pair: z.tuple([by, z.string()]),
      pairs: z.array(z.tuple([by])),
    })
    const fields = await fillReferences(source, describeObject(schema), 'it')
    const values = { group: { by: 'x' }, rows: [{ by: 'rifles' }, { by: 'x' }], pair: ['x', 'y'], pairs: [['x']] }
    expect(Object.keys(referenceErrors(fields, values))).toEqual([
      'content.group.by',
      'content.rows.1.by',
      'content.pair.0',
      'content.pairs.0.value.0',
    ])
    const unknown = describeObject(z.strictObject({ by: reference('people') }))
    await expect(fillReferences(source, unknown, 'it')).rejects.toThrow('unknown collection "people" at "by"')
  })
})

describe('referenceChoices', () => {
  it('le voci scelte tengono l’ordine del file, le altre vengono in coda, e legge anche gli id non di testo', () => {
    const entries = ['a', 'b', '7'].map((id) => ({ id, title: id.toUpperCase() }))
    const choices = referenceChoices(entries, [7, { id: 'a', collection: 'letters' }])
    expect(choices.map(({ value, index, checked }) => [value, index, checked])).toEqual([
      ['a', 1, true],
      ['b', 2, false],
      ['7', 0, true],
    ])
  })
})

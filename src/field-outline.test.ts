import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { contentSource } from '../test/content-source.ts'
import { reference } from '../test/fixtures/references.ts'
import { STORY, storySchema } from '../test/fixtures/stories.ts'
import { definePanelCollections } from './collections.ts'
import { readContents } from './content-read.ts'
import { outlineFields } from './field-outline.ts'
import { describeObject } from './fields.ts'

describe('outlineFields', () => {
  const outline = (shape: z.ZodRawShape) => outlineFields(describeObject(z.strictObject(shape)))

  it('porta i nomi delle scelte, e la raccolta dei riferimenti senza le voci', () => {
    const width = z.enum(['wide', 'narrow']).meta({ options: { wide: 'Full width' } })
    expect(
      outline({
        width,
        tags: z.array(z.enum(['a'])),
        by: reference('categories'),
        all: z.array(reference('products')),
      }),
    ).toEqual([
      {
        key: 'width',
        label: 'width',
        required: true,
        kind: 'choice',
        options: ['wide', 'narrow'],
        names: { wide: 'Full width' },
      },
      { key: 'tags', label: 'tags', required: true, kind: 'choices', options: ['a'] },
      { key: 'by', label: 'by', required: true, kind: 'reference', collection: 'categories' },
      { key: 'all', label: 'all', required: true, kind: 'references', collection: 'products' },
    ])
  })

  it('di un testo o elenco tiene soltanto l’aiuto del sito, non quello del modulo', () => {
    const lines = z.union([z.string(), z.array(z.string())])
    const [plain, helped] = outline({ hours: lines, days: lines.meta({ hint: 'Winter only' }) })
    expect(plain).not.toHaveProperty('hint')
    expect(helped).toMatchObject({ kind: 'lines', hint: 'Winter only' })
  })

  it('scende in gruppi, sequenze, liste e tipi di blocco', async () => {
    const choice = z.enum(['a']).meta({ options: { a: 'First' } })
    const named = { fields: [{ names: { a: 'First' } }] }
    expect(outline({ group: z.strictObject({ choice }), pair: z.tuple([choice]) })).toMatchObject([named, named])
    const from = {
      ...contentSource({ 'stories/launch.yml': STORY }),
      collections: definePanelCollections({
        stories: { title: 'Stories', folder: 'stories', format: 'yaml', schema: storySchema },
        categories: { title: 'Categories', folder: 'categories', format: 'yaml', schema: z.strictObject({}) },
      }),
    }
    const result = await readContents(from, { contents: [{ collection: 'stories', entry: 'launch' }] })
    const fields = result.schemas['1'].fields as Record<string, unknown>[]
    expect(fields.find(({ key }) => key === 'cover')).toMatchObject({ kind: 'union', discriminator: 'kind' })
    expect(fields.find(({ key }) => key === 'blocks')).toMatchObject({
      kind: 'list',
      item: {
        discriminator: 'type',
        variants: [{ value: 'hero', label: 'Hero' }, { value: 'text' }, { value: 'gallery' }],
      },
    })
    expect(JSON.stringify(result.schemas)).not.toContain('"entries"')
    expect(result.schemas['1'].references).toEqual({ categories: [] })
  })
})

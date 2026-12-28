import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { contentSource, FILES, HERO, hero, POST } from '../test/content-source.ts'
import { site, URBAN } from '../test/fixtures/references.ts'
import { definePanelCollections } from './collections.ts'
import { readContents } from './content-read.ts'
import { gitBlobSha } from './content-store.ts'
import { definePanelPages } from './sections.ts'

describe('readContents', () => {
  it('dà i valori del file senza i default, il testo del Markdown e lo sha', async () => {
    const result = await readContents(contentSource(), { contents: [hero, { collection: 'posts', entry: 'hello' }] })
    expect(result).toMatchObject({ lang: 'it' })
    expect(result.contents).toEqual([
      { ...hero, sha: gitBlobSha(HERO), values: { section: 'hero', title: 'Titolo' }, schema: '1' },
      {
        collection: 'posts',
        entry: 'hello',
        sha: gitBlobSha(POST),
        values: { title: 'Ciao', pubDate: '2026-12-28' },
        body: 'Un *testo*.\n',
        schema: '2',
      },
    ])
    expect(result.schemas['1'].fields).toContainEqual(
      expect.objectContaining({ key: 'buttons', kind: 'list', max: 2, defaultValue: [] }),
    )
  })

  it('legge la lingua chiesta', async () => {
    const result = await readContents(contentSource(), { contents: [hero], lang: 'en' })
    expect(result).toMatchObject({ lang: 'en', contents: [{ values: { title: 'Title' } }] })
  })

  it('descrive una volta sola i contenuti con lo stesso schema, anche in sezioni diverse', async () => {
    const schema = () => z.strictObject({ title: z.string() })
    const twice = definePanelPages({
      a: { title: 'A', sections: { top: { title: 'Top', file: 'a.yml', schema: schema() } } },
      b: { title: 'B', sections: { top: { title: 'Top', file: 'b.yml', schema: schema() } } },
    })
    const from = { ...contentSource({ ...FILES, 'a.yml': 'title: A\n', 'b.yml': 'title: B\n' }), pages: twice }
    const result = await readContents(from, {
      contents: [
        { page: 'a', section: 'top' },
        { page: 'b', section: 'top' },
        { collection: 'services', entry: 'web' },
        { collection: 'services', entry: 'seo' },
      ],
    })
    expect(result.contents.map((content) => content.schema)).toEqual(['1', '1', '2', '2'])
    expect(Object.keys(result.schemas)).toEqual(['1', '2'])
  })

  it('elenca le voci dei riferimenti nella lingua del contenuto', async () => {
    const from = { ...site().source, pages: {} }
    const contents = [{ collection: 'products', entry: 'urban' }]
    const italian = await readContents(from, { contents })
    expect(italian.contents[0]).toMatchObject({ sha: gitBlobSha(URBAN), values: { category: 'rifles' } })
    expect(italian.schemas['1'].references).toEqual({
      categories: [
        { id: 'rifles', title: 'Fucili' },
        { id: 'italian-only', title: 'Solo qui' },
      ],
      accessories: [
        { id: 'bipod', title: 'Bipiede' },
        { id: 'scope', title: 'Ottica' },
        { id: 'case', title: 'case' },
      ],
      products: [{ id: 'urban', title: 'Urban' }],
    })
    const english = await readContents(from, { contents, lang: 'en' })
    expect(english.schemas['1'].references.categories).toEqual([{ id: 'en/rifles', title: 'Rifles' }])
  })
})

describe('readContents, le lingue e il ramo', () => {
  it('dove le traduzioni stanno in un file solo lo dice, e legge quello in ogni lingua', async () => {
    const translated = z.strictObject({ title: z.strictObject({ it: z.string(), en: z.string() }) })
    const single = { singleFile: true, schema: translated }
    const from = {
      ...contentSource({
        'h.yml': 'title: { it: Ciao, en: Hello }\n',
        'places/hall.yml': 'title: { it: Sala, en: Hall }\n',
      }),
      pages: definePanelPages({
        home: { title: 'Home', sections: { top: { title: 'Top', file: 'h.yml', ...single } } },
      }),
      collections: definePanelCollections({
        places: { title: 'Places', folder: 'places', format: 'yaml', ...single },
      }),
    }
    const contents = [
      { page: 'home', section: 'top' },
      { collection: 'places', entry: 'hall' },
    ]
    expect((await readContents(from, { contents, lang: 'en' })).contents).toMatchObject([
      { singleFile: true, values: { title: { it: 'Ciao', en: 'Hello' } } },
      { singleFile: true, values: { title: { it: 'Sala', en: 'Hall' } } },
    ])
  })

  it('di una raccolta sola dà i campi, anche se è vuota', async () => {
    const result = await readContents(contentSource({}), {
      contents: [{ collection: 'services' }, { collection: 'posts' }],
    })
    expect(result.contents).toEqual([
      { collection: 'services', schema: '1' },
      { collection: 'posts', body: '', schema: '2' },
    ])
    expect(result.schemas['1'].fields).toContainEqual(expect.objectContaining({ key: 'title', required: true }))
  })

  it('dice se ci sono modifiche non pubblicate, e in locale non ne parla', async () => {
    const from = contentSource()
    expect(await readContents(from, { contents: [hero] })).not.toHaveProperty('unpublished')
    const store = { ...from.store, unpublished: async () => true }
    expect(await readContents({ ...from, store }, { contents: [hero] })).toMatchObject({ unpublished: true })
  })

  it('in un sito senza lingue non ne parla', async () => {
    const result = await readContents({ ...contentSource(), languages: null }, { contents: [hero] })
    expect(result).not.toHaveProperty('lang')
  })
})

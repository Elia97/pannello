import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { collections, languages } from '../test/fixtures/sections.ts'
import {
  definePanelCollections,
  entryFile,
  entryFiles,
  entryIdOf,
  entryQuery,
  findCollection,
  findEntry,
  isEntryId,
  pickLanguage,
} from './collections.ts'

const services = collections.services
const posts = collections.posts

describe('isEntryId', () => {
  it('vuole minuscole, cifre e trattini, e non il nome di una lingua', () => {
    for (const id of ['web', 'web-design', 'a1-b2']) expect(isEntryId(id, languages)).toBe(true)
    for (const id of ['', 'Web', 'web design', '-web', 'web-', 'web--design', '../x', 'en', 42, null]) {
      expect(isEntryId(id, languages)).toBe(false)
    }
    expect(isEntryId('en', null)).toBe(true)
  })
})

describe('i file di una voce', () => {
  it('stanno nella cartella per la lingua di default e in quella della lingua per le altre', () => {
    expect(entryFile(services, 'web', 'it', languages)).toBe('content/services/web.yml')
    expect(entryFile(services, 'web', 'en', languages)).toBe('content/services/en/web.yml')
    expect(entryFile(posts, 'hello', undefined, null)).toBe('content/posts/hello.md')
    expect(entryFiles(services, 'web', languages)).toEqual(['content/services/web.yml', 'content/services/en/web.yml'])
    expect(entryFiles(posts, 'hello', null)).toEqual(['content/posts/hello.md'])
  })

  it('ricava l’indirizzo dal nome del file del formato della collection', () => {
    expect(entryIdOf('web.yml', 'yaml')).toBe('web')
    expect(entryIdOf('hello.md', 'markdown')).toBe('hello')
    expect(entryIdOf('web.yaml', 'yaml')).toBeUndefined()
    expect(entryIdOf('hello.md', 'yaml')).toBeUndefined()
  })
})

describe('findEntry', () => {
  it('trova la voce di una collection registrata, nella lingua chiesta', () => {
    expect(findEntry(collections, languages, { collection: 'services', entry: 'web', lang: 'en' })).toEqual({
      collection: 'services',
      entry: 'web',
      lang: 'en',
      contentLang: 'en',
      definition: services,
      file: 'content/services/en/web.yml',
    })
    expect(findEntry({ posts }, null, { collection: 'posts', entry: 'hello' })?.file).toBe('content/posts/hello.md')
  })

  it('non trova una collection sconosciuta, un indirizzo non valido o una lingua che il sito non ha', () => {
    for (const request of [
      { collection: 'nope', entry: 'web', lang: 'it' },
      { collection: 'constructor', entry: 'web', lang: 'it' },
      { collection: 'services', entry: '../secret', lang: 'it' },
      { collection: 'services', entry: 'web', lang: 'fr' },
      { collection: 'services', entry: 'web' },
    ]) {
      expect(findEntry(collections, languages, request)).toBeUndefined()
    }
  })
})

describe('il resto del registro', () => {
  it('definePanelCollections restituisce il registro com’è', () => {
    expect(definePanelCollections(collections)).toBe(collections)
    expect(findCollection(collections, 'posts')).toBe(posts)
    expect(findCollection(collections, 7)).toBeUndefined()
  })

  it('definePanelCollections si ferma su un campo che il pannello non sa rendere', () => {
    const schema = z.strictObject({ title: z.string(), size: z.bigint() })
    expect(() =>
      definePanelCollections({ works: { title: 'Works', folder: 'content/works', format: 'yaml', schema } }),
    ).toThrow('unsupported schema type "bigint" at "works.size"')
  })

  it('definePanelCollections si ferma su un titleField che non è un testo dello schema', () => {
    const name = z.string()
    const schema = z.strictObject({
      name,
      quote: z.strictObject({ it: name, en: name }).optional(),
      size: z.number(),
      box: z.strictObject({ it: name, size: z.number() }),
    })
    const define = (titleField: string) => () =>
      definePanelCollections({ works: { title: 'Works', folder: 'c/works', format: 'yaml', schema, titleField } })
    for (const field of ['name', 'quote']) expect(define(field)).not.toThrow()
    for (const field of ['nome', 'size', 'box']) {
      expect(define(field)).toThrow(`titleField "${field}" is not a text field of "works"`)
    }
  })

  it('sceglie la lingua chiesta se il sito la ha, altrimenti quella di default', () => {
    expect(pickLanguage(languages, 'en')).toBe('en')
    expect(pickLanguage(languages, 'fr')).toBe('it')
    expect(pickLanguage(null, 'en')).toBeUndefined()
  })

  it('scrive l’indirizzo della collection o della voce', () => {
    expect(entryQuery({ collection: 'services', lang: 'en' })).toBe('collection=services&lang=en')
    expect(entryQuery({ collection: 'posts', entry: 'hello', lang: undefined })).toBe('collection=posts&entry=hello')
  })
})

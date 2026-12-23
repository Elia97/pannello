import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { collections, plain, productSchema, reference, site, URBAN, URBAN_EN } from '../test/fixtures/references.ts'
import { languages } from '../test/fixtures/sections.ts'
import { memoryFiles } from '../test/memory-store.ts'
import { gitBlobSha } from './content-store.ts'
import { addEntry, saveEntry } from './entries.ts'
import { describeObject } from './fields.ts'
import { formDataToValues } from './form-values.ts'
import { localizeReferences } from './references.ts'
import { PanelError } from './save.ts'

function form(entries: Record<string, string>): FormData {
  const data = new FormData()
  for (const [name, value] of Object.entries(entries)) data.set(name, value)
  return data
}

function save(store: ReturnType<typeof site>['store'], lang: string, text: string, content: Record<string, string>) {
  const sent = { collection: 'products', entry: 'urban', lang, sha: gitBlobSha(text), 'content.title': 'Urban' }
  return saveEntry(collections, languages, store, form({ ...sent, ...content }))
}

const UNCHANGED = {
  'content.category': 'rifles',
  'content.accessories.0': 'gone',
  'content.accessories.1': 'scope',
  'content.accessories.2': 'bipod',
}

describe('saveEntry con i riferimenti', () => {
  it('salvare senza cambiare niente non tocca il file, anche con una voce che non c’è più', async () => {
    const { files, store } = site()
    expect((await save(store, 'it', URBAN, UNCHANGED)).changed).toBe(false)
    expect(files.get('c/products/urban.yml')).toBe(URBAN)
  })

  it('tiene la forma degli id del file: un numero, un oggetto, un default', async () => {
    const schema = z.strictObject({
      year: reference('years'),
      main: reference('years'),
      base: reference('years').default({ id: '2024', collection: 'years' }),
      all: z.array(reference('years')).default([{ id: '2024', collection: 'years' }]),
    })
    const years = { title: 'Years', folder: 'c/years', format: 'yaml' as const, schema: plain }
    const registry = { years, logs: { ...years, folder: 'c/logs', schema } }
    const log = 'year: 2024\nmain: { id: "2024", collection: years }\n'
    const { store } = memoryFiles({ 'c/years/2024.yml': '{}\n', 'c/logs/a.yml': log })
    const sent = {
      collection: 'logs',
      entry: 'a',
      sha: gitBlobSha(log),
      'content.year': '2024',
      'content.main': '2024',
    }
    const data = form({ ...sent, 'content.base': '2024', 'content.all.0': '2024' })
    expect((await saveEntry(registry, null, store, data)).changed).toBe(false)
  })

  it('cambia una scelta e aggiunge in coda, tenendo il resto', async () => {
    const { files, store } = site()
    await save(store, 'it', URBAN, {
      ...UNCHANGED,
      'content.category': 'italian-only',
      'content.accessories.0': 'case',
    })
    expect(files.get('c/products/urban.yml')).toBe(
      'title: Urban\ncategory: italian-only # kept\naccessories:\n  - case\n  - scope\n  - bipod\n',
    )
  })

  it('in un’altra lingua scrive l’id con la cartella', async () => {
    const { files, store } = site()
    const content = { 'content.category': 'en/rifles', 'content.accessories.0': 'en/scope' }
    await save(store, 'en', URBAN_EN, { ...content, 'content.accessories.1': 'en/bipod' })
    expect(files.get('c/products/en/urban.yml')).toBe(`${URBAN_EN}  - en/bipod\n`)
  })

  it('rifiuta un riferimento vuoto, a una voce che non c’è, o troppi, senza scrivere', async () => {
    const { files, store } = site()
    for (const wrong of [
      { 'content.category': '' },
      { 'content.category': 'nope' },
      { 'content.category': 'en/rifles' },
      { 'content.accessories.3': 'case' },
    ]) {
      await expect(save(store, 'it', URBAN, { ...UNCHANGED, ...wrong })).rejects.toThrow(PanelError)
    }
    expect(files.get('c/products/urban.yml')).toBe(URBAN)
  })
})

describe('formDataToValues con i riferimenti', () => {
  it('senza una scelta non c’è un valore, e una lista facoltativa con un minimo si può svuotare', () => {
    const values = formDataToValues(
      describeObject(productSchema),
      form({ 'content.category': '', 'content.spare': '' }),
    )
    expect(values).toEqual({ accessories: [] })
  })
})

describe('addEntry con i riferimenti', () => {
  const sent = {
    collection: 'products',
    entry: 'new',
    lang: 'it',
    'content.title': 'New',
    'content.category': 'rifles',
  }

  it('ogni lingua cita le voci della sua, da qualunque lingua si parta', async () => {
    for (const [lang, folder] of [
      ['it', ''],
      ['en', 'en/'],
    ] as const) {
      const { files, store } = site()
      const content = { 'content.category': `${folder}rifles`, 'content.accessories.0': `${folder}scope` }
      await addEntry(collections, languages, store, form({ ...sent, ...content, lang }))
      expect(files.get('c/products/new.yml')).toBe('title: New\ncategory: rifles\naccessories:\n  - scope\n')
      expect(files.get('c/products/en/new.yml')).toBe('title: New\ncategory: en/rifles\naccessories:\n  - en/scope\n')
    }
  })

  it('una voce che manca in una lingua è rifiutata, con il messaggio sul campo', async () => {
    const { files, source } = site()
    const data = form({ ...sent, 'content.category': 'italian-only' })
    await expect(addEntry(collections, languages, source.store, data)).rejects.toThrow(PanelError)
    expect(files.has('c/products/new.yml')).toBe(false)
    const fields = describeObject(productSchema)
    const errors = async (category: string) =>
      (await localizeReferences(source, fields, { category }, 'it')).errors['content.category']
    expect(await errors('italian-only')).toBe(
      'La voce «italian-only» non c’è in tutte le lingue del sito: scegline un’altra.',
    )
    expect(await errors('nope')).toContain('«nope» non c’è più')
    expect(await errors('rifles')).toBeUndefined()
  })
})

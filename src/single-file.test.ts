import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { form } from '../test/actions.ts'
import { reference } from '../test/fixtures/references.ts'
import { languages } from '../test/fixtures/sections.ts'
import { memoryFiles } from '../test/memory-store.ts'
import { definePanelCollections } from './collections.ts'
import { gitBlobSha } from './content-store.ts'
import { addEntry, removeEntry, saveEntry } from './entries.ts'
import { countEntries, entryTitle, listEntries } from './entry-list.ts'
import { describeObject } from './fields.ts'
import { fillReferences } from './references.ts'
import { saveSection } from './save.ts'
import { definePanelPages, findTarget } from './sections.ts'

const both = z.strictObject({ it: z.string().min(1), en: z.string().min(1) })
const PLACE = 'title:\n  it: Sala # kept\n  en: Hall\npartner: town\narticle: hello\n'
const HERO = 'title:\n  it: Ciao # kept\n  en: Hello\narticle: hello\n'

const collections = definePanelCollections({
  places: {
    title: 'Places',
    folder: 'c/places',
    format: 'yaml',
    singleFile: true,
    schema: z.strictObject({
      title: both,
      partner: reference('partners').optional(),
      article: reference('articles').optional(),
    }),
  },
  partners: {
    title: 'Partners',
    folder: 'c/partners',
    format: 'yaml',
    singleFile: true,
    schema: z.strictObject({ title: z.string() }),
  },
  articles: {
    title: 'Articles',
    folder: 'c/articles',
    format: 'yaml',
    schema: z.strictObject({ title: z.string(), place: reference('places').optional() }),
  },
})

const pages = definePanelPages({
  home: {
    title: 'Home',
    sections: {
      hero: {
        title: 'Hero',
        file: 'c/home/hero.yml',
        singleFile: true,
        schema: z.strictObject({ title: both, article: reference('articles').optional() }),
      },
    },
  },
})

function site() {
  const memory = memoryFiles({
    'c/home/hero.yml': HERO,
    'c/places/hall.yml': PLACE,
    'c/partners/town.yml': 'title: Comune\n',
    'c/articles/hello.yml': 'title: Ciao\nplace: hall\n',
    'c/articles/en/hello.yml': 'title: Hello\nplace: hall\n',
  })
  return { ...memory, source: { store: memory.store, collections, languages } }
}

const TITLE = { 'content.title.it': 'Sala', 'content.title.en': 'Hall' }

describe('una sezione con un file solo', () => {
  it('si salva nel suo file da ogni lingua in cui si naviga, e la lingua resta', async () => {
    for (const lang of ['it', 'en']) {
      const { files, store } = site()
      expect(findTarget(pages, languages, { page: 'home', section: 'hero', lang })).toMatchObject({
        lang,
        contentLang: 'it',
        file: 'c/home/hero.yml',
      })
      const sent = { page: 'home', section: 'hero', lang, sha: gitBlobSha(HERO), 'content.article': 'hello' }
      const data = form({ ...sent, 'content.title.it': 'Ciao', 'content.title.en': 'Hi' })
      expect(await saveSection(pages, collections, languages, store, data)).toMatchObject({ lang, changed: true })
      expect(files.get('c/home/hero.yml')).toBe(HERO.replace('Hello', 'Hi'))
      expect(files.has('c/home/en/hero.yml')).toBe(false)
    }
  })
})

describe('una raccolta con un file solo', () => {
  it('elenca e conta le stesse voci in ogni lingua, con il titolo in quella di default', async () => {
    const { store } = site()
    for (const lang of ['it', 'en']) {
      expect(await listEntries(store, collections.places, lang, languages)).toEqual([
        { id: 'hall', title: 'Sala', draft: false },
      ])
      expect(await countEntries(store, collections, lang, languages)).toEqual({ places: 1, partners: 1, articles: 1 })
    }
  })

  it('un titolo tradotto si legge nella lingua di default, e vuoto lascia l’indirizzo', () => {
    const title = (text: string) => entryTitle(text, collections.places, languages, 'web')
    expect(title('title: { it: Sala, en: Hall }\n')).toBe('Sala')
    expect(title('title: { en: Hall }\n')).toBe('web')
    expect(entryTitle('title: { it: Sala }\n', collections.places, null, 'web')).toBe('web')
  })

  it('creare, salvare e togliere toccano un file, anche navigando in inglese', async () => {
    const { files, store } = site()
    const paths = [...files.keys()]
    const entry = { collection: 'places', entry: 'inn', lang: 'en' }
    const content = { ...TITLE, 'content.partner': 'town', 'content.article': 'hello' }
    expect(await addEntry(collections, languages, store, form({ ...entry, ...content }))).toEqual(entry)
    expect([...files.keys()]).toEqual([...paths, 'c/places/inn.yml'])
    const created = files.get('c/places/inn.yml') ?? ''
    expect(created).toBe('title:\n  it: Sala\n  en: Hall\npartner: town\narticle: hello\n')

    const changed = { ...entry, sha: gitBlobSha(created), ...content, 'content.title.en': 'Inn' }
    expect(await saveEntry(collections, languages, store, form(changed))).toMatchObject({ lang: 'en', changed: true })
    expect(files.get('c/places/inn.yml')).toBe(created.replace('Hall', 'Inn'))

    const sha = gitBlobSha(files.get('c/places/inn.yml') ?? '')
    await removeEntry(collections, languages, store, form({ ...entry, sha }))
    expect([...files.keys()]).toEqual(paths)
  })
})

describe('i riferimenti con un file solo', () => {
  it('una raccolta con un file solo si cita senza la lingua, anche da una voce inglese', async () => {
    const { files, source, store } = site()
    const [, place] = await fillReferences(source, describeObject(collections.articles.schema), 'en')
    expect(place).toMatchObject({ entries: [{ id: 'hall', title: 'Sala' }] })
    const data = { collection: 'articles', entry: 'new', lang: 'en', 'content.title': 'New', 'content.place': 'hall' }
    await addEntry(collections, languages, store, form(data))
    expect(files.get('c/articles/new.yml')).toBe('title: New\nplace: hall\n')
    expect(files.get('c/articles/en/new.yml')).toBe('title: New\nplace: hall\n')
  })

  it('una voce che manca in un’altra lingua si può citare da un file solo', async () => {
    const { files, store } = site()
    files.delete('c/articles/en/hello.yml')
    const data = { collection: 'places', entry: 'inn', lang: 'en', ...TITLE, 'content.article': 'hello' }
    await addEntry(collections, languages, store, form(data))
    expect(files.get('c/places/inn.yml')).toContain('article: hello')
  })
})

import { z } from 'astro/zod'
import { describe, expect, it, vi } from 'vitest'

import { collections as shop, site } from '../test/fixtures/references.ts'
import { collections, languages, pages } from '../test/fixtures/sections.ts'
import { memoryFiles } from '../test/memory-store.ts'
import { definePanelCollections } from './collections.ts'
import { type ContentStore, EntryExistsError, gitBlobSha, StaleShaError } from './content-store.ts'
import { messages } from './messages.ts'
import { type ContentChange, ContentProblemsError, saveContents } from './save-contents.ts'

const HERO = 'section: hero\ntitle: Titolo # kept\n'
const WEB = 'title: Web # kept\n'
const POST = '---\ntitle: Ciao\npubDate: 2026-12-28\n---\n\nUn testo.\n'
const FILES = { 'test/fixtures/hero.yml': HERO, 'content/services/web.yml': WEB, 'content/posts/hello.md': POST }

const message = (files: string[]) => `fix(content): ${files.join(', ')}`
const { services, posts } = collections

function edit(file: keyof typeof FILES, values: Record<string, unknown>, more: { sha?: string; body?: string } = {}) {
  const { schema, format } = {
    'test/fixtures/hero.yml': { schema: pages.homepage.sections.hero.schema, format: 'yaml' as const },
    'content/services/web.yml': services,
    'content/posts/hello.md': posts,
  }[file]
  const target = { file, schema, format, lang: 'it' }
  const revise = () => ({ values, body: more.body ?? '', errors: {} })
  return { target, baseSha: more.sha ?? gitBlobSha(FILES[file]), revise }
}

const creation = (entry: string, values: Record<string, unknown>): ContentChange => ({
  entry: { definition: services, entry, lang: 'it' },
  content: { values, body: '', errors: {} },
})

function start(store?: Partial<ContentStore>) {
  const memory = memoryFiles(FILES)
  const source = { store: { ...memory.store, ...store }, collections, languages }
  return { ...memory, save: (contents: ContentChange[]) => saveContents(source, contents, message) }
}

async function problems(run: Promise<unknown>) {
  const error = await run.catch((caught: unknown) => caught)
  expect(error).toBeInstanceOf(ContentProblemsError)
  return (error as ContentProblemsError).problems
}

describe('saveContents', () => {
  it('scrive modifiche e voci nuove in un commit solo, con il messaggio di chi chiama', async () => {
    const { files, commits, save } = start()
    const saved = await save([
      edit('test/fixtures/hero.yml', { section: 'hero', title: 'Nuovo', buttons: [] }),
      edit('content/posts/hello.md', { title: 'Ciao', pubDate: '2026-12-28', draft: false }, { body: 'Un altro.' }),
      creation('seo', { title: 'SEO' }),
    ])
    const written = {
      'test/fixtures/hero.yml': 'section: hero\ntitle: Nuovo # kept\n',
      'content/posts/hello.md': POST.replace('Un testo', 'Un altro'),
      'content/services/seo.yml': 'title: SEO\n',
      'content/services/en/seo.yml': 'title: SEO\n',
    }
    expect(Object.fromEntries(files)).toEqual({ ...FILES, ...written })
    expect(commits).toEqual([`fix(content): ${Object.keys(written).join(', ')}`])
    const shas = Object.entries(written).map(([path, text]) => ({ path, sha: gitBlobSha(text) }))
    expect(saved).toEqual([
      { changed: true, files: [shas[0]] },
      { changed: true, files: [shas[1]] },
      { changed: true, files: [shas[2], shas[3]] },
    ])
  })

  it('un contenuto rimasto uguale non entra nel commit, e senza cambiamenti il commit non c’è', async () => {
    const { commits, save } = start()
    const same = edit('content/services/web.yml', { title: 'Web' })
    const unchanged = { changed: false, files: [{ path: 'content/services/web.yml', sha: gitBlobSha(WEB) }] }
    expect(await save([same])).toEqual([unchanged])
    expect(commits).toEqual([])
    const saved = await save([same, edit('test/fixtures/hero.yml', { section: 'hero', title: 'Nuovo' })])
    expect(saved[0]).toEqual(unchanged)
    expect(commits).toEqual(['fix(content): test/fixtures/hero.yml'])
  })
})

describe('saveContents e gli errori', () => {
  it('dà insieme gli errori di tutti i contenuti, ciascuno sul suo campo, e non scrive niente', async () => {
    const { files, commits, save } = start()
    const found = await problems(
      save([
        edit('test/fixtures/hero.yml', { section: 'hero', title: '', buttons: [{ label: 'Vai', url: '/', x: 1 }] }),
        edit('content/services/web.yml', { title: 'Mobile' }),
        creation('seo', JSON.parse('{"title": "SEO", "__proto__": {}}')),
      ]),
    )
    expect(found).toEqual([
      {
        index: 0,
        reason: 'invalid',
        errors: { 'content.title': messages.required, 'content.buttons.0.x': messages.unknownField },
      },
      { index: 2, reason: 'invalid', errors: { 'content.__proto__': messages.unknownField } },
    ])
    expect(Object.fromEntries(files)).toEqual(FILES)
    expect(commits).toEqual([])
  })

  it('una chiave sconosciuta è un errore anche dove lo schema la ignora', async () => {
    const definition = definePanelCollections({
      open: { title: 'Open', folder: 'content/open', format: 'yaml', schema: z.object({ title: z.string() }) },
    }).open
    const { save } = start()
    const change = {
      entry: { definition, entry: 'a', lang: 'it' },
      content: { values: { title: 'A', x: 1 }, body: '', errors: {} },
    }
    expect(await problems(save([change]))).toEqual([
      { index: 0, reason: 'invalid', errors: { 'content.x': messages.unknownField } },
    ])
  })
})

describe('saveContents e l’archivio', () => {
  it('distingue una versione superata, un file che non c’è, una voce che esiste già e un file ripetuto', async () => {
    const { files, save } = start()
    const gone = edit('content/services/web.yml', { title: 'X' })
    const found = await problems(
      save([
        edit('test/fixtures/hero.yml', { section: 'hero', title: '' }, { sha: 'old' }),
        { ...gone, target: { ...gone.target, file: 'content/services/gone.yml' } },
        creation('web', { title: 'Web' }),
        creation('seo', { title: 'SEO' }),
        creation('seo', { title: 'Altro' }),
      ]),
    )
    expect(found).toEqual([
      { index: 0, reason: 'stale', errors: { 'content.title': messages.required } },
      { index: 1, reason: 'missing', errors: {} },
      { index: 2, reason: 'exists', errors: {} },
      { index: 4, reason: 'repeated', errors: {} },
    ])
    expect(Object.fromEntries(files)).toEqual(FILES)
  })

  it('un contenuto cambiato durante il salvataggio è un problema suo, un ramo andato avanti di tutti', async () => {
    const contents = [edit('content/services/web.yml', { title: 'Mobile' }), creation('seo', { title: 'SEO' })]
    const refused = async (error: Error) => {
      const commit = async () => {
        throw error
      }
      return (await problems(start({ commit }).save(contents))).map(({ index, reason }) => [index, reason])
    }
    expect(await refused(new StaleShaError('content/services/web.yml'))).toEqual([[0, 'stale']])
    expect(await refused(new EntryExistsError('content/services/en/seo.yml'))).toEqual([[1, 'exists']])
    expect(await refused(new StaleShaError('content/pannello'))).toEqual([
      [0, 'stale'],
      [1, 'stale'],
    ])
  })

  it('un altro errore dell’archivio passa', async () => {
    const commit = async () => {
      throw new Error('disk full')
    }
    await expect(start({ commit }).save([creation('seo', { title: 'SEO' })])).rejects.toThrow('disk full')
  })
})

describe('saveContents e i riferimenti', () => {
  it('controlla le voci indicate, e legge una volta sola ogni elenco', async () => {
    const { source } = site()
    const list = vi.spyOn(source.store, 'list')
    const product = (entry: string, category: string): ContentChange => ({
      entry: { definition: shop.products, entry, lang: 'it' },
      content: { values: { title: entry, category }, body: '', errors: {} },
    })
    const contents = [product('one', 'rifles'), product('two', 'gone'), product('three', 'italian-only')]
    expect(await problems(saveContents(source, contents, message))).toEqual([
      { index: 1, reason: 'invalid', errors: { 'content.category': messages.missingReference('gone') } },
      {
        index: 2,
        reason: 'invalid',
        errors: { 'content.category': messages.untranslatedReference('italian-only') },
      },
    ])
    const folders = list.mock.calls.map(([folder]) => folder)
    expect(folders).toHaveLength(new Set(folders).size)
  })
})

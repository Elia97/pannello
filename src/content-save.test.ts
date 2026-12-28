import { afterEach, describe, expect, it, vi } from 'vitest'

import { callTool, PANEL_URL } from '../test/call-tool.ts'
import { FILES, HERO, hero, POST } from '../test/content-source.ts'
import { site } from '../test/fixtures/references.ts'
import { collections, languages, pages } from '../test/fixtures/sections.ts'
import { memoryFiles } from '../test/memory-store.ts'
import type { ContentSource } from './content-list.ts'
import { MAX_CONTENTS } from './content-read.ts'
import { type ContentStore, gitBlobSha, StaleShaError } from './content-store.ts'

const web = { collection: 'services', entry: 'web', sha: gitBlobSha(FILES['content/services/web.yml']) }
const post = { collection: 'posts', entry: 'hello', sha: gitBlobSha(POST) }
const title = { ...hero, sha: gitBlobSha(HERO) }

function start(store: Partial<ContentStore> = {}) {
  const memory = memoryFiles(FILES)
  const source: ContentSource = { store: { ...memory.store, ...store }, pages, collections, languages }
  const save = async (contents: unknown[], from = source) => {
    const { isError, content } = await callTool(from, 'save_content', { contents })
    return { isError, text: content[0]?.text ?? '' }
  }
  return { ...memory, source, save }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('save_content', () => {
  it('salva modifiche e voci nuove in un commit solo, segnato come di Claude', async () => {
    const { files, commits, save } = start()
    const english = FILES['test/fixtures/en/hero.yml']
    const { isError, text } = await save([
      { ...title, values: { title: 'Nuovo' } },
      { ...hero, lang: 'en', sha: gitBlobSha(english), values: { title: 'New' } },
      { ...post, body: 'Un altro testo.' },
      { collection: 'services', entry: 'app', create: true, values: { title: 'App' } },
      { ...web, values: { title: 'Siti web' } },
    ])
    expect(isError).toBeUndefined()
    const written = {
      'test/fixtures/hero.yml': HERO.replace('Titolo', 'Nuovo'),
      'test/fixtures/en/hero.yml': english.replace('Title', 'New'),
      'content/posts/hello.md': POST.replace('Un *testo*', 'Un altro testo'),
      'content/services/app.yml': 'title: App\n',
      'content/services/en/app.yml': 'title: App\n',
    }
    expect(Object.fromEntries(files)).toEqual({ ...FILES, ...written })
    const paths = Object.keys(written).map((path) => `- ${path}`)
    expect(commits).toEqual([`fix(content): 5 file salvati da Claude\n\n${paths.join('\n')}`])
    const sha = (path: keyof typeof written) => gitBlobSha(written[path])
    expect(JSON.parse(text)).toEqual({
      contents: [
        { ...hero, lang: 'it', changed: true, sha: sha('test/fixtures/hero.yml') },
        { ...hero, lang: 'en', changed: true, sha: sha('test/fixtures/en/hero.yml') },
        { collection: 'posts', entry: 'hello', lang: 'it', changed: true, sha: sha('content/posts/hello.md') },
        {
          collection: 'services',
          entry: 'app',
          created: true,
          shas: { it: sha('content/services/app.yml'), en: sha('content/services/en/app.yml') },
        },
        { ...web, lang: 'it', changed: false },
      ],
      panel: PANEL_URL,
    })
  })

  it('un file solo sta nel titolo del commit, e in un sito senza lingue lo sha è uno', async () => {
    const { source, commits, save } = start()
    const single = { ...source, languages: null }
    const created = { collection: 'posts', entry: 'due', create: true, body: 'Ciao.' }
    const { text } = await save([{ ...created, values: { title: 'Due', pubDate: '2026-12-29' } }], single)
    expect(commits).toEqual(['fix(content): content/posts/due.md salvato da Claude'])
    expect(JSON.parse(text).contents).toEqual([
      { collection: 'posts', entry: 'due', created: true, sha: expect.any(String) },
    ])
    await save([{ ...web, values: {} }], single)
    expect(commits).toHaveLength(1)
  })

  it('i riferimenti di una voce nuova valgono in ogni lingua', async () => {
    const { source, files } = site()
    const product = { collection: 'products', entry: 'nuovo', create: true, lang: 'en' }
    const values = { title: 'Nuovo', category: 'en/rifles' }
    const { isError } = await callTool({ ...source, pages: {} }, 'save_content', { contents: [{ ...product, values }] })
    expect(isError).toBeUndefined()
    expect(files.get('c/products/nuovo.yml')).toContain('category: rifles')
    expect(files.get('c/products/en/nuovo.yml')).toContain('category: en/rifles')
  })
})

describe('gli errori di save_content', () => {
  it('dice insieme ogni campo di ogni contenuto, e non salva niente', async () => {
    const { files, commits, save } = start()
    const { isError, text } = await save([
      { ...title, values: { title: null, buttons: [{ label: 'Vai' }], subtitel: 'x' } },
      { ...post, values: { pubDate: null } },
      { collection: 'posts', entry: 'due', create: true, values: { title: 'Due' } },
      { ...web, values: { title: 'Mobile' } },
    ])
    expect(isError).toBe(true)
    expect(text).toBe(
      [
        'Non è stato salvato niente.',
        'homepage/hero in «it»: questi campi sono da correggere.',
        '- subtitel: Lo schema non ha questo campo.',
        '- title: Campo obbligatorio.',
        '- buttons.0.url: Campo obbligatorio.',
        'posts/hello in «it»: questi campi sono da correggere.',
        '- pubDate: Campo obbligatorio.',
        'posts/due: questi campi sono da correggere.',
        '- pubDate: Scrivi una data, come 2026-12-28.',
      ].join('\n'),
    )
    expect(Object.fromEntries(files)).toEqual(FILES)
    expect(commits).toEqual([])
  })

  it('una versione superata, una voce che c’è già o non c’è più e un doppione dicono che cosa fare', async () => {
    const { save } = start()
    const { text } = await save([
      { ...title, sha: 'old', values: { title: 'Nuovo' } },
      { ...web, values: { title: 'Uno' } },
      { ...web, values: { summary: 'Due' } },
      { ...web, entry: 'gone' },
      { collection: 'services', entry: 'seo', create: true, values: { title: 'SEO' } },
    ])
    expect(text.split('\n').slice(1)).toEqual([
      expect.stringMatching(/^homepage\/hero in «it»: .*Rileggilo con read_content/),
      expect.stringMatching(/^services\/web in «it»: .*due volte/),
      expect.stringMatching(/^services\/gone in «it»: .*la voce «gone» non c’è in «it»/),
      expect.stringMatching(/^services\/seo: questa voce c’è già/),
    ])
  })

  it('se il ramo va avanti durante il salvataggio, una modifica si rilegge e una voce nuova si ripete', async () => {
    const commit = async () => {
      throw new StaleShaError('content/pannello')
    }
    const { text } = await start({ commit }).save([
      { ...web, values: { title: 'Uno' } },
      { collection: 'services', entry: 'app', create: true, values: { title: 'App' } },
    ])
    expect(text).toMatch(/services\/web in «it»: .*Rileggilo[^\n]*\nservices\/app: .*Ripeti la richiesta/)
  })
})

describe('le richieste che save_content rifiuta', () => {
  it.each([
    [{ ...hero, values: {} }, 'homepage/hero: serve lo sha'],
    [{ ...web, create: true }, 'services/web: serve lo sha'],
    [{ ...hero, create: true }, 'le sezioni ci sono già'],
    [{ collection: 'services', create: true }, 'si indica con collection ed entry'],
    [{ collection: 'services', entry: 'Due Parole', create: true }, 'services/Due Parole: L’indirizzo vuole'],
    [{ collection: 'services', entry: 'en', create: true }, 'non il nome di una lingua'],
    [{ collection: 'team', entry: 'x', create: true }, 'La raccolta «team» non c’è.'],
    [{ collection: 'services', sha: 'x' }, 'si indica con page e section'],
    [{ ...web, body: 'Testo' }, 'services/web: non ha un testo in Markdown'],
    [{ collection: 'services', entry: 'app', create: true, body: '' }, 'services/app: non ha un testo'],
    [{ ...web, lang: 'fr' }, 'services/web: La lingua «fr» non c’è.'],
    [{ sha: 'x' }, 'Il contenuto 1 della richiesta: Ogni contenuto si indica con'],
  ])('%o dice che cosa cambiare', async (content, message) => {
    const { save, commits } = start()
    const { isError, text } = await save([content])
    expect(isError).toBe(true)
    expect(text).toContain(message)
    expect(commits).toEqual([])
  })

  it('accetta da 1 a 20 contenuti', async () => {
    const { save } = start()
    expect((await save([])).isError).toBe(true)
    expect((await save(Array(MAX_CONTENTS + 1).fill(web))).text).not.toContain('due volte')
    expect((await save(Array(MAX_CONTENTS).fill(web))).text).toContain('due volte')
  })

  it('un errore dell’archivio resta nel log', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const commit = () => Promise.reject(new Error('token leaked'))
    const { text } = await start({ commit }).save([{ ...web, values: { title: 'Uno' } }])
    expect(text).toBe('Qualcosa non ha funzionato: riprova.')
    expect(log).toHaveBeenCalled()
  })
})

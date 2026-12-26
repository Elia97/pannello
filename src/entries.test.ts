import { describe, expect, it } from 'vitest'

import { collections, languages } from '../test/fixtures/sections.ts'
import { memoryFiles } from '../test/memory-store.ts'
import { type ContentStore, gitBlobSha } from './content-store.ts'
import { addEntry, removeEntry, saveEntry } from './entries.ts'
import { countEntries, entryTitle, listEntries } from './entry-list.ts'
import { PanelError } from './save.ts'

const WEB = 'title: Web # kept\n'
const POST = '---\ntitle: Hello\npubDate: 2026-01-01\ndraft: true\n---\n\nFirst.\n'

function site() {
  return memoryFiles({
    'content/services/web.yml': WEB,
    'content/services/en/web.yml': 'title: Web EN\n',
    'content/posts/hello.md': POST,
    'content/posts/en/hello.md': POST,
  })
}

function form(fields: Record<string, string>): FormData {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

async function rejection(run: Promise<unknown>): Promise<PanelError> {
  const error = await run.catch((caught: unknown) => caught)
  expect(error).toBeInstanceOf(PanelError)
  return error as PanelError
}

const failing = (error: Error): ContentStore => ({
  ...site().store,
  create: async () => {
    throw error
  },
  remove: async () => {
    throw error
  },
})

describe('saveEntry', () => {
  const sent = { collection: 'services', entry: 'web', lang: 'it', sha: gitBlobSha(WEB), 'content.title': 'Mobile' }

  it('riscrive la voce nella sua lingua tenendo il commento', async () => {
    const { files, store } = site()
    expect(await saveEntry(collections, languages, store, form(sent))).toMatchObject({
      collection: 'services',
      entry: 'web',
      lang: 'it',
      changed: true,
    })
    expect(files.get('content/services/web.yml')).toBe('title: Mobile # kept\n')
    expect(files.get('content/services/en/web.yml')).toBe('title: Web EN\n')
  })

  it('un Markdown salva frontmatter e corpo, con gli a capo del browser', async () => {
    const { files, store } = site()
    const post = {
      collection: 'posts',
      entry: 'hello',
      lang: 'en',
      sha: gitBlobSha(POST),
      'content.title': 'Hello',
      'content.pubDate': '2026-02-01',
      body: 'One.\r\nTwo.',
    }
    await saveEntry(collections, languages, store, form(post))
    expect(files.get('content/posts/en/hello.md')).toBe(
      '---\ntitle: Hello\npubDate: 2026-02-01\ndraft: false\n---\n\nOne.\nTwo.\n',
    )
  })

  it('una voce che non c’è, senza archivio o su una versione superata', async () => {
    const { store } = site()
    for (const wrong of [{ entry: 'Web' }, { collection: 'nope' }, { lang: 'fr' }]) {
      expect((await rejection(saveEntry(collections, languages, store, form({ ...sent, ...wrong })))).code).toBe(
        'BAD_REQUEST',
      )
    }
    expect((await rejection(saveEntry(collections, languages, undefined, form(sent)))).code).toBe('FORBIDDEN')
    const stale = form({ ...sent, sha: 'old' })
    expect((await rejection(saveEntry(collections, languages, store, stale))).code).toBe('CONFLICT')
  })
})

describe('addEntry', () => {
  const sent = { collection: 'services', entry: 'seo', lang: 'en', 'content.title': 'SEO' }

  it('crea la voce in tutte le lingue, con lo stesso contenuto, in un commit', async () => {
    const { files, commits, store } = site()
    expect(await addEntry(collections, languages, store, form(sent))).toEqual({
      collection: 'services',
      entry: 'seo',
      lang: 'en',
    })
    expect(files.get('content/services/seo.yml')).toBe('title: SEO\n')
    expect(files.get('content/services/en/seo.yml')).toBe('title: SEO\n')
    expect(commits).toEqual(['fix(content): content/services/seo creato dal pannello'])
  })

  it('un Markdown nasce con frontmatter e corpo', async () => {
    const { files, store } = site()
    const post = { collection: 'posts', entry: 'news', 'content.title': 'News', 'content.pubDate': '2026-03-01' }
    await addEntry(collections, languages, store, form({ ...post, body: 'Body' }))
    expect(files.get('content/posts/news.md')).toBe(
      '---\ntitle: News\npubDate: 2026-03-01\ndraft: false\n---\n\nBody\n',
    )
  })

  it('rifiuta un indirizzo già usato, non valido o una collection che non c’è', async () => {
    const { files, store } = site()
    const taken = await rejection(addEntry(collections, languages, store, form({ ...sent, entry: 'web' })))
    expect(taken).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('Esiste già') })
    expect(files.get('content/services/web.yml')).toBe(WEB)
    for (const wrong of [{ entry: 'Not Valid' }, { entry: 'en' }, { collection: 'nope' }, { 'content.title': '' }]) {
      expect((await rejection(addEntry(collections, languages, store, form({ ...sent, ...wrong })))).code).toBe(
        'BAD_REQUEST',
      )
    }
    expect((await rejection(addEntry(collections, languages, undefined, form(sent)))).code).toBe('FORBIDDEN')
  })

  it('un altro errore dell’archivio passa', async () => {
    await expect(addEntry(collections, languages, failing(new Error('disk')), form(sent))).rejects.toThrow('disk')
  })
})

describe('removeEntry', () => {
  const sent = { collection: 'services', entry: 'web', lang: 'en', sha: gitBlobSha('title: Web EN\n') }

  it('toglie la voce da tutte le lingue', async () => {
    const { files, store } = site()
    expect(await removeEntry(collections, languages, store, form(sent))).toEqual({ collection: 'services', lang: 'en' })
    expect(files.has('content/services/web.yml')).toBe(false)
    expect(files.has('content/services/en/web.yml')).toBe(false)
  })

  it('su una versione superata non toglie niente, e senza versione è BAD_REQUEST', async () => {
    const { files, store } = site()
    const stale = await rejection(removeEntry(collections, languages, store, form({ ...sent, sha: 'old' })))
    expect(stale).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('non è stata tolta') })
    expect(files.has('content/services/web.yml')).toBe(true)
    const { sha: _sha, ...withoutSha } = sent
    expect((await rejection(removeEntry(collections, languages, store, form(withoutSha)))).code).toBe('BAD_REQUEST')
  })

  it('un altro errore dell’archivio passa', async () => {
    await expect(removeEntry(collections, languages, failing(new Error('disk')), form(sent))).rejects.toThrow('disk')
  })
})

describe('listEntries', () => {
  it('elenca le voci della lingua con il titolo, o l’indirizzo dove il titolo manca', async () => {
    const { store } = memoryFiles({
      'content/services/web.yml': WEB,
      'content/services/blank.yml': 'title: ""\n',
      'content/services/broken.yml': 'title: [\n',
      'content/services/notes.txt': 'x',
      'content/services/Bad Name.yml': 'title: X\n',
      'content/services/en/web.yml': 'title: Web EN\n',
    })
    const services = collections.services
    expect(await listEntries(store, services, 'it', languages)).toEqual([
      { id: 'web', title: 'Web', draft: false },
      { id: 'blank', title: 'blank', draft: false },
      { id: 'broken', title: 'broken', draft: false },
    ])
    expect(await listEntries(store, services, 'en', languages)).toEqual([{ id: 'web', title: 'Web EN', draft: false }])
  })

  it('segna le bozze, solo dove lo schema ha il campo', async () => {
    const draft = '---\ntitle: Soon\ndraft: true\n---\n'
    const { store } = memoryFiles({
      'content/posts/hello.md': POST.replace('draft: true', 'draft: false'),
      'content/posts/soon.md': draft,
      'content/services/web.yml': 'title: Web\ndraft: true\n',
    })
    const posts = await listEntries(store, collections.posts, 'it', languages)
    expect(posts.map(({ id, draft }) => [id, draft])).toEqual([
      ['hello', false],
      ['soon', true],
    ])
    expect((await listEntries(store, collections.services, 'it', languages))[0]?.draft).toBe(false)
    expect(await countEntries(store, collections, 'it', languages)).toEqual({ services: 1, posts: 2 })
    expect(await countEntries(store, collections, 'en', languages)).toEqual({ services: 0, posts: 0 })
  })

  it('il titolo di un Markdown viene dal frontmatter', () => {
    expect(entryTitle(POST, collections.posts, languages, 'hello')).toBe('Hello')
  })
})

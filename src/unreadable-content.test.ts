import { afterEach, describe, expect, it, vi } from 'vitest'

import { callTool } from '../test/call-tool.ts'
import { FILES, HERO, hero } from '../test/content-source.ts'
import { site, URBAN } from '../test/fixtures/references.ts'
import { collections, languages, pages } from '../test/fixtures/sections.ts'
import { memoryFiles } from '../test/memory-store.ts'
import { gitBlobSha } from './content-store.ts'
import { messages } from './messages.ts'

const HERO_FILE = 'test/fixtures/hero.yml'
const WEB_FILE = 'content/services/web.yml'
const UNCLOSED = 'title: "Aperto\n'
const web = { collection: 'services', entry: 'web' }

function start(broken: Record<string, string>) {
  const { store, files, commits } = memoryFiles({ ...FILES, ...broken })
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const { isError, content } = await callTool({ store, pages, collections, languages }, name, args)
    return { isError, text: content[0]?.text ?? '' }
  }
  return { files, commits, call }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('un file con lo YAML non valido', () => {
  it('read_content dice qual è, accanto agli altri errori della richiesta', async () => {
    const { call } = start({
      [HERO_FILE]: UNCLOSED,
      [WEB_FILE]: 'title: *missing\n',
      'content/posts/hello.md': '---\ntitle: Uno\ntitle: Due\n---\n\nTesto.\n',
    })
    const post = { collection: 'posts', entry: 'hello' }
    const { isError, text } = await call('read_content', { contents: [hero, web, post, { ...web, entry: 'app' }] })
    expect(isError).toBe(true)
    expect(text.split('\n')).toEqual([
      messages.unreadableFile(HERO_FILE),
      messages.unreadableFile(WEB_FILE),
      messages.unreadableFile('content/posts/hello.md'),
      messages.unknownEntry('services', 'app', 'it'),
    ])
  })

  it.each([
    ['un testo non chiuso', UNCLOSED],
    ['un elenco', '- a\n- b\n'],
    ['un file vuoto', ''],
  ])('%s: save_content dice qual è, e non salva niente', async (_, broken) => {
    const { files, commits, call } = start({ [WEB_FILE]: broken })
    const contents = [
      { ...hero, sha: gitBlobSha(HERO), values: { title: 'Nuovo' } },
      { ...web, sha: gitBlobSha(broken), values: { title: 'Mobile' } },
    ]
    expect(await call('save_content', { contents })).toEqual({
      isError: true,
      text: `${messages.nothingSaved}\nservices/web in «it»: ${messages.unreadableFile(WEB_FILE)}`,
    })
    expect(Object.fromEntries(files)).toEqual({ ...FILES, [WEB_FILE]: broken })
    expect(commits).toEqual([])
  })

  it('con uno sha superato save_content dice il file, non di rileggere', async () => {
    const { call } = start({ [WEB_FILE]: UNCLOSED })
    const { text } = await call('save_content', { contents: [{ ...web, sha: 'old', values: { title: 'Mobile' } }] })
    expect(text).toContain(messages.unreadableFile(WEB_FILE))
    expect(text).not.toContain(messages.staleContent)
  })

  it('un errore dell’archivio durante il salvataggio non passa per un file da correggere', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { source } = site()
    const list = () => Promise.reject(new Error('archive down'))
    const change = { collection: 'products', entry: 'urban', sha: gitBlobSha(URBAN), values: { title: 'Nuovo' } }
    const from = { ...source, pages: {}, store: { ...source.store, list } }
    const { content } = await callTool(from, 'save_content', { contents: [change] })
    expect(content[0]?.text).toBe(messages.unexpected)
    expect(log).toHaveBeenCalled()
  })

  it('list_content elenca lo stesso la voce, con l’id al posto del titolo', async () => {
    const { isError, text } = await start({ [WEB_FILE]: UNCLOSED }).call('list_content')
    expect(isError).toBeUndefined()
    expect(text).toContain('{"id":"web","title":"web"')
  })
})

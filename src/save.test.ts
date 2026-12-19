import { describe, expect, it } from 'vitest'

import { languages, pages } from '../test/fixtures/sections.ts'
import {
  ContentConflictError,
  type ContentStore,
  gitBlobSha,
  NothingToPublishError,
  StaleShaError,
  UnprotectedBaseError,
} from './content-store.ts'
import { PanelError, previewContent, publishContent, saveSection } from './save.ts'

const SOURCE = 'section: hero\ntitle: Old title\n'
const NEW = 'section: hero\ntitle: New title\n'

const unused = async (): Promise<never> => {
  throw new Error('not used here')
}

function memoryStore(text = SOURCE, write?: ContentStore['write']): ContentStore & { written: string[][] } {
  const written: string[][] = []
  return {
    mode: 'local',
    written,
    read: async () => ({ text, sha: gitBlobSha(text) }),
    list: unused,
    create: unused,
    remove: unused,
    write:
      write ??
      (async (path, next, _sha, message) => {
        written.push([path, next, message])
        return { text: next, sha: gitBlobSha(next) }
      }),
  }
}

function form(fields: Record<string, string>): FormData {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

const valid = { page: 'homepage', section: 'hero', lang: 'it', sha: gitBlobSha(SOURCE), 'content.title': 'New title' }
const hero = { page: 'homepage', section: 'hero' }

async function rejection(run: Promise<unknown>): Promise<PanelError> {
  const error = await run.catch((caught: unknown) => caught)
  expect(error).toBeInstanceOf(PanelError)
  return error as PanelError
}

describe('saveSection', () => {
  it('senza un archivio attivo risponde FORBIDDEN', async () => {
    expect((await rejection(saveSection(pages, languages, undefined, form(valid)))).code).toBe('FORBIDDEN')
  })

  it('una pagina, una sezione o una lingua sconosciute, o la versione mancante, sono BAD_REQUEST', async () => {
    const store = memoryStore()
    for (const wrong of [{ section: 'nope' }, { page: 'contact' }, { lang: 'fr' }]) {
      expect((await rejection(saveSection(pages, languages, store, form({ ...valid, ...wrong })))).code).toBe(
        'BAD_REQUEST',
      )
    }
    const { sha: _sha, ...withoutSha } = valid
    expect((await rejection(saveSection(pages, languages, store, form(withoutSha)))).code).toBe('BAD_REQUEST')
  })

  it('un valore che lo schema rifiuta è BAD_REQUEST, con il messaggio che rimanda ai campi', async () => {
    const error = await rejection(saveSection(pages, languages, memoryStore(), form({ ...valid, 'content.title': '' })))
    expect(error.code).toBe('BAD_REQUEST')
    expect(error.message).toBe('Il contenuto non è valido: correggi i campi segnati.')
  })

  it('scrive il file riscritto con il messaggio del commit', async () => {
    const store = memoryStore()
    const result = await saveSection(pages, languages, store, form(valid))
    expect(store.written).toEqual([
      ['test/fixtures/hero.yml', NEW, 'fix(content): test/fixtures/hero.yml aggiornato dal pannello'],
    ])
    expect(result).toEqual({ ...hero, lang: 'it', sha: gitBlobSha(NEW), changed: true })
  })

  it('in un’altra lingua scrive il file nella cartella della lingua', async () => {
    const store = memoryStore()
    const result = await saveSection(pages, languages, store, form({ ...valid, lang: 'en' }))
    expect(store.written[0]?.[0]).toBe('test/fixtures/en/hero.yml')
    expect(result.lang).toBe('en')
  })

  it('in un sito senza lingue ignora la lingua', async () => {
    const store = memoryStore()
    const { lang: _lang, ...withoutLang } = valid
    expect((await saveSection(pages, null, store, form(withoutLang))).lang).toBeUndefined()
    expect(store.written[0]?.[0]).toBe('test/fixtures/hero.yml')
  })

  it('non scrive niente se il contenuto è identico e la versione è quella letta', async () => {
    const store = memoryStore()
    const result = await saveSection(pages, languages, store, form({ ...valid, 'content.title': 'Old title' }))
    expect(result).toEqual({ ...hero, lang: 'it', sha: gitBlobSha(SOURCE), changed: false })
    expect(store.written).toEqual([])
  })

  it('una versione superata è CONFLICT, un altro errore passa com’è', async () => {
    const stale = memoryStore(SOURCE, async (path) => {
      throw new StaleShaError(path)
    })
    expect((await rejection(saveSection(pages, languages, stale, form(valid)))).code).toBe('CONFLICT')
    const broken = memoryStore(SOURCE, async () => {
      throw new Error('disk full')
    })
    await expect(saveSection(pages, languages, broken, form(valid))).rejects.toThrow('disk full')
  })
})

describe('publishContent', () => {
  it('rifiuta senza archivio e in locale, e pubblica con l’archivio che lo sa fare', async () => {
    expect((await rejection(publishContent(undefined))).code).toBe('FORBIDDEN')
    expect((await rejection(publishContent(memoryStore()))).code).toBe('BAD_REQUEST')
    const publish = async () => ({ url: 'https://github.com/o/r/pull/7', number: 7 })
    expect(await publishContent({ ...memoryStore(), publish })).toEqual({
      url: 'https://github.com/o/r/pull/7',
      number: 7,
    })
  })
})

describe('publishContent senza il controllo ci', () => {
  it('traduce il ramo principale senza regole in FORBIDDEN, e lascia passare gli altri errori', async () => {
    const refused = async () => {
      throw new UnprotectedBaseError('main')
    }
    const error = await rejection(publishContent({ ...memoryStore(), publish: refused }))
    expect(error.code).toBe('FORBIDDEN')
    expect(error.message).toContain('«ci»')
    const broken = async () => {
      throw new Error('boom')
    }
    await expect(publishContent({ ...memoryStore(), publish: broken })).rejects.toThrow('boom')
  })

  it('traduce il conflitto con main in CONFLICT e il ramo senza modifiche in BAD_REQUEST', async () => {
    const conflict = async () => {
      throw new ContentConflictError('content/pannello')
    }
    const error = await rejection(publishContent({ ...memoryStore(), publish: conflict }))
    expect(error.code).toBe('CONFLICT')
    expect(error.message).toContain('restano salvate')
    const nothing = async () => {
      throw new NothingToPublishError('content/pannello')
    }
    expect((await rejection(publishContent({ ...memoryStore(), publish: nothing }))).code).toBe('BAD_REQUEST')
  })
})

describe('previewContent', () => {
  it('rifiuta senza archivio, è null in locale e passa l’anteprima dell’archivio', async () => {
    expect((await rejection(previewContent(undefined))).code).toBe('FORBIDDEN')
    expect(await previewContent(memoryStore())).toBeNull()
    expect(await previewContent({ ...memoryStore(), preview: async () => undefined })).toBeNull()
    const ready = { state: 'ready' as const, url: 'https://site-abc.vercel.app' }
    expect(await previewContent({ ...memoryStore(), preview: async () => ready })).toEqual(ready)
  })
})

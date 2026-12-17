import { describe, expect, it } from 'vitest'

import { sections } from '../test/fixtures/sections.ts'
import { type ContentStore, gitBlobSha, StaleShaError } from './content-store.ts'
import { PanelError, publishContent, saveSection } from './save.ts'

const SOURCE = 'section: hero\ntitle: Old title\n'

function memoryStore(text = SOURCE, write?: ContentStore['write']): ContentStore & { written: string[] } {
  const written: string[] = []
  return {
    mode: 'local',
    written,
    read: async () => ({ text, sha: gitBlobSha(text) }),
    write:
      write ??
      (async (_path, next) => {
        written.push(next)
        return { text: next, sha: gitBlobSha(next) }
      }),
  }
}

function form(fields: Record<string, string>): FormData {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

const valid = { section: 'hero', sha: gitBlobSha(SOURCE), 'content.title': 'New title' }

async function rejection(run: Promise<unknown>): Promise<PanelError> {
  const error = await run.catch((caught: unknown) => caught)
  expect(error).toBeInstanceOf(PanelError)
  return error as PanelError
}

describe('saveSection', () => {
  it('senza un archivio attivo risponde FORBIDDEN', async () => {
    expect((await rejection(saveSection(sections, undefined, form(valid)))).code).toBe('FORBIDDEN')
  })

  it('una sezione sconosciuta o senza versione è BAD_REQUEST', async () => {
    const store = memoryStore()
    expect((await rejection(saveSection(sections, store, form({ ...valid, section: 'nope' })))).code).toBe(
      'BAD_REQUEST',
    )
    const { sha: _sha, ...withoutSha } = valid
    expect((await rejection(saveSection(sections, store, form(withoutSha)))).code).toBe('BAD_REQUEST')
  })

  it('un valore che lo schema rifiuta è BAD_REQUEST con il messaggio dello schema', async () => {
    const error = await rejection(saveSection(sections, memoryStore(), form({ ...valid, 'content.title': '' })))
    expect(error.code).toBe('BAD_REQUEST')
    expect(error.message).toContain('title')
  })

  it('scrive il file riscritto con il messaggio del commit', async () => {
    const store = memoryStore()
    const result = await saveSection(sections, store, form(valid))
    expect(store.written).toEqual(['section: hero\ntitle: New title\n'])
    expect(result).toEqual({ section: 'hero', sha: gitBlobSha('section: hero\ntitle: New title\n'), changed: true })
  })

  it('non scrive niente se il contenuto è identico e la versione è quella letta', async () => {
    const store = memoryStore()
    const result = await saveSection(sections, store, form({ ...valid, 'content.title': 'Old title' }))
    expect(result).toEqual({ section: 'hero', sha: gitBlobSha(SOURCE), changed: false })
    expect(store.written).toEqual([])
  })

  it('una versione superata è CONFLICT, un altro errore passa com’è', async () => {
    const stale = memoryStore(SOURCE, async (path) => {
      throw new StaleShaError(path)
    })
    expect((await rejection(saveSection(sections, stale, form(valid)))).code).toBe('CONFLICT')
    const broken = memoryStore(SOURCE, async () => {
      throw new Error('disk full')
    })
    await expect(saveSection(sections, broken, form(valid))).rejects.toThrow('disk full')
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

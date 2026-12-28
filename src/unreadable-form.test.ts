import { describe, expect, it } from 'vitest'

import { form } from '../test/actions.ts'
import { collections, languages, pages } from '../test/fixtures/sections.ts'
import { memoryFiles } from '../test/memory-store.ts'
import { gitBlobSha } from './content-store.ts'
import { saveEntry } from './entries.ts'
import { readableEntry } from './entry-document.ts'
import { messages } from './messages.ts'
import { saveSection } from './save.ts'

const HERO = 'test/fixtures/hero.yml'
const POST = 'content/posts/hello.md'
const UNCLOSED = 'title: "Open\n'
const UNCLOSED_POST = `---\n${UNCLOSED}---\n\nText.\n`
const hero = { page: 'homepage', section: 'hero', lang: 'it', 'content.title': 'New' }
const post = { collection: 'posts', entry: 'hello', lang: 'it', 'content.title': 'New', body: 'Text.' }

describe('un contenuto con lo YAML non valido, nel modulo', () => {
  it('leggerlo non dà niente, e un file sano dà i suoi valori', () => {
    expect(readableEntry(UNCLOSED, 'yaml')).toBeUndefined()
    expect(readableEntry(UNCLOSED_POST, 'markdown')).toBeUndefined()
    expect(readableEntry('title: Web\n', 'yaml')).toEqual({ values: { title: 'Web' }, body: '' })
  })

  it.each([
    ['un testo non chiuso', UNCLOSED],
    ['un elenco', '- a\n- b\n'],
    ['un file vuoto', ''],
  ])('%s: Salva dice quale file è, e non scrive niente', async (_, broken) => {
    const { store, files, commits } = memoryFiles({ [HERO]: broken })
    const saving = saveSection(pages, collections, languages, store, form({ ...hero, sha: gitBlobSha(broken) }))
    await expect(saving).rejects.toMatchObject({ code: 'BAD_REQUEST', message: messages.saveUnreadable(HERO) })
    expect(files.get(HERO)).toBe(broken)
    expect(commits).toEqual([])
  })

  it('rotto dopo l’apertura del modulo, lo dice al posto della versione superata', async () => {
    const { store } = memoryFiles({ [POST]: UNCLOSED_POST })
    const saving = saveEntry(collections, languages, store, form({ ...post, sha: 'old' }))
    await expect(saving).rejects.toMatchObject({ code: 'BAD_REQUEST', message: messages.saveUnreadable(POST) })
  })
})

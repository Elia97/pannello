import { describe, expect, it } from 'vitest'

import { form } from '../test/actions.ts'
import { collections, languages } from '../test/fixtures/sections.ts'
import { memoryFiles } from '../test/memory-store.ts'
import { findEntry } from './collections.ts'
import { findFile, saveEntry } from './entries.ts'
import { messages } from './messages.ts'
import { goneUrl } from './view.ts'

const WEB = 'content/services/web.yml'

describe('una voce tolta da altri', () => {
  const sent = { collection: 'services', entry: 'gone', lang: 'it', sha: 'old', 'content.title': 'Mobile' }

  it('salvarla dice che non c’è più, e non scrive niente', async () => {
    const { store, commits } = memoryFiles({ [WEB]: 'title: Web\n' })
    const gone = { code: 'NOT_FOUND', message: messages.saveMissing }
    await expect(saveEntry(collections, languages, store, form(sent))).rejects.toMatchObject(gone)
    expect(commits).toEqual([])
  })

  it('leggerla non dà niente, e un altro errore dell’archivio passa', async () => {
    const { store } = memoryFiles({ [WEB]: 'title: Web\n' })
    expect((await findFile(store, WEB))?.text).toBe('title: Web\n')
    expect(await findFile(store, 'content/services/gone.yml')).toBeUndefined()
    const down = { ...store, read: () => Promise.reject(new Error('down')) }
    await expect(findFile(down, WEB)).rejects.toThrow('down')
    await expect(saveEntry(collections, languages, down, form(sent))).rejects.toThrow('down')
  })

  it('il suo indirizzo rimanda all’elenco della raccolta, nella stessa lingua', () => {
    const target = findEntry(collections, languages, { collection: 'services', entry: 'gone', lang: 'en' })
    expect(target && goneUrl('/pannello', target)).toBe('/pannello?collection=services&lang=en&outcome=missing')
  })
})

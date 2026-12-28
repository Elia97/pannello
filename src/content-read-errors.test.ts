import { afterEach, describe, expect, it, vi } from 'vitest'

import { callTool } from '../test/call-tool.ts'
import { contentSource, hero } from '../test/content-source.ts'
import { MAX_CONTENTS, MAX_RESULT_LENGTH, type ReadRequest } from './content-read.ts'

const read = async (request: ReadRequest, from = contentSource()) => {
  const { isError, content } = await callTool(from, 'read_content', { ...request })
  return { isError, text: content[0]?.text ?? '' }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('gli errori di read_content', () => {
  it.each([
    [{ page: 'about', section: 'hero' }, 'La pagina «about» non c’è. Le pagine: homepage, contact.'],
    [{ page: 'homepage', section: 'faq' }, 'la sezione «faq» non c’è. Le sue sezioni: hero.'],
    [{ page: 'contact', section: 'intro' }, 'non ha ancora un contenuto in «it»'],
    [{ collection: 'team', entry: 'x' }, 'La raccolta «team» non c’è. Le raccolte: services, posts.'],
    [{ collection: 'services', entry: 'app' }, 'la voce «app» non c’è in «it»: list_content'],
    [{ collection: 'services', entry: '../secrets' }, 'la voce «../secrets» non c’è'],
    [{ page: 'homepage' }, 'si indica con page e section'],
    [{ ...hero, collection: 'services', entry: 'web' }, 'si indica con page e section'],
    [{ page: '__proto__', section: 'hero' }, 'La pagina «__proto__» non c’è.'],
  ])('%o dice che cosa chiedere al suo posto', async (address, message) => {
    const { isError, text } = await read({ contents: [address] })
    expect(isError).toBe(true)
    expect(text).toContain(message)
  })

  it('arrivano tutti insieme, ciascuno una volta', async () => {
    const wrong = { collection: 'services', entry: 'app' }
    const { text } = await read({ contents: [hero, wrong, wrong, { page: 'about', section: 'hero' }] })
    expect(text.split('\n')).toHaveLength(2)
  })

  it('una lingua che non c’è dice quali ci sono', async () => {
    expect((await read({ contents: [hero], lang: 'fr' })).text).toBe(
      'La lingua «fr» non c’è. Le lingue del sito: it, en.',
    )
    const single = { ...contentSource(), languages: null }
    expect((await read({ contents: [hero], lang: 'it' }, single)).text).toContain('una lingua sola')
    const unwritten = await read({ contents: [{ page: 'contact', section: 'intro' }] }, single)
    expect(unwritten.text).toContain('non ha ancora un contenuto: chiedine un’altra.')
  })

  it('un sito senza raccolte lo dice', async () => {
    const empty = { ...contentSource(), collections: {} }
    expect((await read({ contents: [{ collection: 'x', entry: 'y' }] }, empty)).text).toContain('Il sito non ne ha.')
  })
})

describe('i limiti di read_content', () => {
  it('un risultato troppo lungo dice quanti contenuti chiedere', async () => {
    const long = `title: ${'x'.repeat(MAX_RESULT_LENGTH / 2)}\n`
    const from = contentSource({ 'content/services/web.yml': long, 'content/services/seo.yml': long })
    const web = { collection: 'services', entry: 'web' }
    const both = await read({ contents: [web, { collection: 'services', entry: 'seo' }] }, from)
    expect(both).toMatchObject({ isError: true, text: expect.stringContaining('circa 1.') })
    expect((await read({ contents: [web] }, from)).isError).toBeUndefined()
    const alone = await read(
      { contents: [web] },
      contentSource({ 'content/services/web.yml': long + long.replace('title', 'summary') }),
    )
    expect(alone).toMatchObject({ isError: true, text: expect.stringContaining('nel pannello') })
  })

  it('accetta da 1 a 20 contenuti', async () => {
    expect((await read({ contents: [] })).isError).toBe(true)
    expect((await read({ contents: Array(MAX_CONTENTS).fill(hero) })).isError).toBeUndefined()
    expect((await read({ contents: Array(MAX_CONTENTS + 1).fill(hero) })).isError).toBe(true)
  })

  it('un errore dell’archivio resta nel log, anche accanto a un indirizzo sbagliato', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const from = contentSource()
    const store = { ...from.store, read: () => Promise.reject(new Error('token leaked')) }
    const { text } = await read({ contents: [{ page: 'about', section: 'hero' }, hero] }, { ...from, store })
    expect(text).toBe('Qualcosa non ha funzionato: riprova.')
    expect(log).toHaveBeenCalled()
  })
})

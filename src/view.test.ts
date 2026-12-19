import { describe, expect, it } from 'vitest'

import { collections, languages, pages } from '../test/fixtures/sections.ts'
import { resolveView, viewLang, viewQuery } from './view.ts'

const view = (query: string) => resolveView(pages, collections, languages, new URLSearchParams(query))

describe('resolveView', () => {
  it('una sezione, come prima, anche senza parametri', () => {
    expect(view('page=contact&section=intro&lang=en')).toMatchObject({ kind: 'section', target: { page: 'contact' } })
    expect(view('')).toMatchObject({ kind: 'section', target: { page: 'homepage', section: 'hero', lang: 'it' } })
    expect(view('collection=nope')).toMatchObject({ kind: 'section' })
  })

  it('l’elenco, la voce nuova, la voce e la conferma del togliere', () => {
    expect(view('collection=services&lang=en')).toMatchObject({ kind: 'entries', collection: 'services', lang: 'en' })
    expect(view('collection=services&lang=fr')).toMatchObject({ kind: 'entries', lang: 'it' })
    expect(view('collection=posts&new')).toMatchObject({ kind: 'new', collection: 'posts' })
    expect(view('collection=services&entry=web&lang=en')).toMatchObject({
      kind: 'entry',
      target: { entry: 'web', file: 'content/services/en/web.yml' },
    })
    expect(view('collection=services&entry=web&remove')).toMatchObject({ kind: 'remove', target: { lang: 'it' } })
    expect(view('collection=services&entry=Not%20valid')).toMatchObject({ kind: 'entries' })
  })

  it('senza pagine apre la prima collection, e senza niente non c’è vista', () => {
    expect(resolveView({}, collections, null, new URLSearchParams())).toMatchObject({
      kind: 'entries',
      collection: 'services',
      lang: undefined,
    })
    expect(resolveView({}, {}, null, new URLSearchParams())).toBeUndefined()
  })
})

describe('viewQuery', () => {
  it('riscrive l’indirizzo della vista, anche in un’altra lingua', () => {
    const cases: [string, string][] = [
      ['page=contact&section=intro&lang=it', 'page=contact&section=intro&lang=en'],
      ['collection=services&entry=web&lang=it', 'collection=services&entry=web&lang=en'],
      ['collection=services&entry=web&remove', 'collection=services&entry=web&lang=en&remove'],
      ['collection=posts&new', 'collection=posts&lang=en&new'],
      ['collection=posts', 'collection=posts&lang=en'],
    ]
    for (const [query, expected] of cases) {
      const resolved = view(query)
      if (!resolved) throw new Error(`no view for ${query}`)
      expect(viewQuery(resolved, 'en')).toBe(expected)
      expect(viewLang(resolved)).toBe('it')
    }
    const entry = view('collection=services&entry=web&lang=en')
    expect(entry && viewQuery(entry)).toBe('collection=services&entry=web&lang=en')
  })
})

import { describe, expect, it } from 'vitest'

import { collections, languages, pages } from '../test/fixtures/sections.ts'
import { panelUrl, resolveView, viewCanvas, viewLang, viewPlace, viewQuery } from './view.ts'

const view = (query: string) => resolveView(pages, collections, languages, new URLSearchParams(query))

describe('resolveView', () => {
  it('senza parametri, o con una pagina o una collection che non c’è, l’ingresso', () => {
    expect(view('')).toEqual({ kind: 'home', lang: 'it' })
    expect(view('lang=en')).toEqual({ kind: 'home', lang: 'en' })
    expect(view('page=nope')).toMatchObject({ kind: 'home' })
    expect(view('collection=nope')).toMatchObject({ kind: 'home' })
  })

  it('una sezione, o la prima della pagina', () => {
    expect(view('page=contact&section=intro&lang=en')).toMatchObject({ kind: 'section', target: { page: 'contact' } })
    expect(view('page=homepage')).toMatchObject({ kind: 'section', target: { section: 'hero', lang: 'it' } })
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

  it('senza pagine resta l’ingresso, e senza niente non c’è vista', () => {
    expect(resolveView({}, collections, null, new URLSearchParams())).toEqual({ kind: 'home', lang: undefined })
    expect(resolveView({}, {}, null, new URLSearchParams())).toBeUndefined()
  })
})

describe('viewQuery', () => {
  it('riscrive l’indirizzo della vista, anche in un’altra lingua', () => {
    const cases: [string, string][] = [
      ['', 'lang=en'],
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

describe('viewPlace', () => {
  it('dice al menu dove si è', () => {
    const cases: [string, object][] = [
      ['', { home: true, lang: 'it' }],
      ['page=contact&lang=en', { home: false, page: 'contact', section: 'intro', lang: 'en' }],
      ['collection=posts', { home: false, collection: 'posts', lang: 'it' }],
      ['collection=services&entry=web', { home: false, collection: 'services', lang: 'it' }],
    ]
    for (const [query, place] of cases) {
      const resolved = view(query)
      expect(resolved && viewPlace(resolved)).toEqual(place)
    }
  })
})

describe('panelUrl', () => {
  it('unisce la vista e l’esito, e senza niente resta la rotta', () => {
    expect(panelUrl('/pannello', '')).toBe('/pannello')
    expect(panelUrl('/pannello', '', 'published')).toBe('/pannello?outcome=published')
    expect(panelUrl('/pannello', 'lang=en', 'published')).toBe('/pannello?lang=en&outcome=published')
    expect(viewQuery({ kind: 'home', lang: undefined })).toBe('')
  })
})

describe('viewCanvas', () => {
  const component = () => null
  const canvas = (query: string) => {
    const resolved = view(query)
    if (resolved?.kind === 'section') resolved.target.entry = { ...resolved.target.entry, component }
    if (resolved?.kind === 'entry') resolved.target.definition = { ...resolved.target.definition, component }
    return resolved && viewCanvas(resolved, '/pannello/', languages, { parent: 'Parent', current: 'Current' })
  }

  it('una sezione e una voce con il componente hanno il canvas, nella loro lingua', () => {
    expect(canvas('page=homepage')).toEqual({
      action: '/pannello/anteprima',
      languages: [],
      place: 'Parent › Current',
      kind: 'section',
    })
    expect(canvas('collection=services&entry=web&lang=en')).toMatchObject({
      action: '/pannello/anteprima/en',
      kind: 'entry',
    })
  })

  it('con un file solo offre l’anteprima in ogni lingua, a partire da quella in cui si naviga', () => {
    const resolved = view('page=homepage&lang=en')
    if (resolved?.kind !== 'section') throw new Error('not a section')
    resolved.target.entry = { ...resolved.target.entry, component, singleFile: true }
    expect(viewCanvas(resolved, '/pannello', languages, { current: 'Current' })).toMatchObject({
      action: '/pannello/anteprima/en',
      languages: [
        { lang: 'it', action: '/pannello/anteprima' },
        { lang: 'en', action: '/pannello/anteprima/en' },
      ],
    })
    expect(viewCanvas(resolved, '/pannello', null, { current: 'Current' })?.languages).toEqual([])
    const one = { default: 'it', all: ['it'] }
    expect(viewCanvas(resolved, '/pannello', one, { current: 'Current' })?.languages).toEqual([])
  })

  it('le altre viste, o una sezione senza componente, no', () => {
    expect(canvas('collection=services')).toBeUndefined()
    const plain = view('page=homepage')
    expect(plain && viewCanvas(plain, '/pannello', null, { current: 'Current' })).toBeUndefined()
  })
})

import { describe, expect, it } from 'vitest'

import { languages, collections as listed, pages as registered } from '../test/fixtures/sections.ts'
import { type CanvasContent, canvasContent } from './canvas-content.ts'
import { definePanelCollections, type PanelCollections } from './collections.ts'
import { readMarks } from './field-marks.ts'
import { definePanelPages } from './sections.ts'

const Hero = () => 'hero'
const Entry = () => 'entry'

const pages = definePanelPages({
  ...registered,
  homepage: {
    title: 'Homepage',
    sections: { hero: { ...registered.homepage.sections.hero, component: Hero } },
  },
})
const collections = definePanelCollections({
  services: { ...listed.services, component: Entry },
  posts: { ...listed.posts, component: Entry },
})

function submit(values: Record<string, string>, from: PanelCollections = collections) {
  const data = new FormData()
  for (const [name, value] of Object.entries({ lang: 'it', ...values })) data.set(name, value)
  return canvasContent(pages, from, languages, data)
}

const hero = { page: 'homepage', section: 'hero', 'content.section': 'hero' }

describe('il contenuto del canvas', () => {
  it('una sezione dà il suo componente e i valori del modulo, marcati e con i default dello schema', () => {
    const content = submit({ ...hero, 'content.title': 'Hello' }) as CanvasContent
    expect(content.component).toBe(Hero)
    expect(content.props.buttons).toEqual([])
    expect(readMarks(String(content.props.title))).toEqual({ text: 'Hello', names: ['content.title'] })
  })

  it('valori che lo schema rifiuta danno gli errori sui campi, per una sezione e per una voce', () => {
    expect(submit({ ...hero, 'content.title': '' })).toEqual({ errors: { 'content.title': 'Campo obbligatorio.' } })
    expect(submit({ collection: 'services', entry: 'web', 'content.title': '' })).toEqual({
      errors: { 'content.title': 'Campo obbligatorio.' },
    })
  })

  it('una voce arriva al componente come una voce di Astro, e un documento con il corpo in HTML', () => {
    const service = submit({ collection: 'services', entry: 'web', 'content.title': 'Web' }) as CanvasContent
    expect(service.props.entry).toMatchObject({ id: 'web', collection: 'services' })
    expect(service.html).toBeUndefined()
    const post = submit({
      collection: 'posts',
      entry: 'hello',
      'content.title': 'Hello',
      'content.pubDate': '2026-02-01',
      body: 'One **two**.',
    }) as CanvasContent
    expect((post.props.entry as { data: { pubDate: Date } }).data.pubDate).toBeInstanceOf(Date)
    expect(post.html).toBe('<!--pannello:body--><p>One <strong>two</strong>.</p>\n<!--/pannello:body-->')
  })

  it('senza un componente, o senza una sezione, non c’è niente da rendere', () => {
    expect(submit({ page: 'contact', section: 'intro' })).toBeUndefined()
    expect(submit({ collection: 'services', entry: 'web' }, listed)).toBeUndefined()
    expect(submit({})).toBeUndefined()
  })
})

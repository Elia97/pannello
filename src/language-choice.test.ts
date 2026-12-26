import { describe, expect, it } from 'vitest'

import { collections, languages, pages } from '../test/fixtures/sections.ts'
import type { PanelCollections } from './collections.ts'
import { hasLanguageChoice } from './language-choice.ts'
import type { PanelPage, PanelPages } from './sections.ts'
import { resolveView } from './view.ts'

describe('hasLanguageChoice', () => {
  const single = <T extends object>(record: Record<string, T>) =>
    Object.fromEntries(Object.entries(record).map(([key, value]) => [key, { ...value, singleFile: true }]))
  const onePages = Object.fromEntries(
    Object.entries<PanelPage>(pages).map(([page, value]) => [page, { ...value, sections: single(value.sections) }]),
  )
  const choice = (query: string, ownPages: PanelPages, registry: PanelCollections) => {
    const resolved = resolveView(ownPages, registry, languages, new URLSearchParams(query))
    return resolved && hasLanguageChoice(resolved, ownPages, registry, languages)
  }

  it('una sezione o una raccolta con un file solo non la ha, le altre sì', () => {
    const queries = ['page=homepage', 'collection=services', 'collection=services&new', 'collection=services&entry=web']
    for (const query of queries) {
      expect(choice(query, pages, collections)).toBe(true)
      expect(choice(query, onePages, single(collections))).toBe(false)
    }
  })

  it('l’ingresso la tiene finché qualcosa ha un file per lingua', () => {
    expect(choice('', pages, collections)).toBe(true)
    expect(choice('', onePages, collections)).toBe(true)
    expect(choice('', onePages, single(collections))).toBe(false)
  })

  it('in un sito con una lingua sola non c’è', () => {
    expect(hasLanguageChoice({ kind: 'home', lang: undefined }, pages, collections, null)).toBe(false)
    const one = { default: 'it', all: ['it'] }
    expect(hasLanguageChoice({ kind: 'home', lang: 'it' }, pages, collections, one)).toBe(false)
  })
})

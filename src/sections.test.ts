import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { languages, pages } from '../test/fixtures/sections.ts'
import { definePanelPages, findTarget, localizedFile, resolveTarget, targetQuery } from './sections.ts'

describe('definePanelPages', () => {
  it('si ferma su un campo che il pannello non sa rendere, con pagina e sezione', () => {
    const schema = z.strictObject({ section: z.literal('hero'), size: z.bigint() })
    expect(() =>
      definePanelPages({
        homepage: { title: 'Home', sections: { hero: { title: 'Hero', file: 'hero.yml', schema } } },
      }),
    ).toThrow('unsupported schema type "bigint" at "homepage.hero.size"')
  })
})

describe('localizedFile', () => {
  it('lascia piatta la lingua di default e mette le altre nella loro cartella', () => {
    expect(localizedFile('src/content/homepage/hero.yml', 'it', languages)).toBe('src/content/homepage/hero.yml')
    expect(localizedFile('src/content/homepage/hero.yml', 'en', languages)).toBe('src/content/homepage/en/hero.yml')
    expect(localizedFile('hero.yml', 'en', languages)).toBe('en/hero.yml')
    expect(localizedFile('src/content/homepage/hero.yml', undefined, null)).toBe('src/content/homepage/hero.yml')
  })
})

describe('findTarget', () => {
  it('trova pagina, sezione e lingua, con il file della lingua', () => {
    const target = findTarget(pages, languages, { page: 'contact', section: 'intro', lang: 'en' })
    expect(target).toMatchObject({
      page: 'contact',
      section: 'intro',
      lang: 'en',
      file: 'test/fixtures/contact/en/intro.yml',
    })
  })

  it('rifiuta ciò che non c’è, anche una chiave ereditata', () => {
    for (const request of [
      { page: 'nope', section: 'hero', lang: 'it' },
      { page: 'homepage', section: 'intro', lang: 'it' },
      { page: 'homepage', section: 'toString', lang: 'it' },
      { page: 'homepage', section: 'hero', lang: 'fr' },
      { page: 'homepage', section: 'hero' },
    ]) {
      expect(findTarget(pages, languages, request)).toBeUndefined()
    }
  })

  it('in un sito senza lingue non chiede la lingua', () => {
    expect(findTarget(pages, null, { page: 'homepage', section: 'hero' })).toMatchObject({ lang: undefined })
  })
})

describe('resolveTarget', () => {
  it('senza richiesta apre la prima sezione della prima pagina, nella lingua di default', () => {
    expect(resolveTarget(pages, languages, {})).toMatchObject({ page: 'homepage', section: 'hero', lang: 'it' })
  })

  it('tiene ciò che la richiesta ha di valido e completa il resto', () => {
    expect(resolveTarget(pages, languages, { page: 'contact', section: 'hero', lang: 'en' })).toMatchObject({
      page: 'contact',
      section: 'intro',
      lang: 'en',
    })
    expect(resolveTarget(pages, languages, { page: 'nope', lang: 'fr' })).toMatchObject({
      page: 'homepage',
      lang: 'it',
    })
    expect(resolveTarget(pages, null, { lang: 'en' })).toMatchObject({ lang: undefined })
  })

  it('senza pagine, o con una pagina senza sezioni, non trova niente', () => {
    expect(resolveTarget({}, null, {})).toBeUndefined()
    expect(resolveTarget({ empty: { title: 'Empty', sections: {} } }, null, {})).toBeUndefined()
  })
})

describe('targetQuery', () => {
  it('scrive pagina, sezione e, se c’è, la lingua', () => {
    expect(targetQuery({ page: 'home page', section: 'hero', lang: 'en' })).toBe('page=home+page&section=hero&lang=en')
    expect(targetQuery({ page: 'homepage', section: 'hero', lang: undefined })).toBe('page=homepage&section=hero')
  })
})

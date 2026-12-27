import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { collections, languages } from '../test/fixtures/sections.ts'
import { memoryFiles } from '../test/memory-store.ts'
import { gitBlobSha } from './content-store.ts'
import { saveEntry } from './entries.ts'
import { omitDefaults } from './schema-defaults.ts'

const link = z.strictObject({ label: z.string(), blank: z.boolean().default(false) })
const schema = z.strictObject({
  title: z.string(),
  draft: z.boolean().default(false).meta({ label: 'Draft' }),
  size: z.enum(['small', 'large']).default('small').optional(),
  tags: z.array(z.string()).default([]),
  main: link.optional(),
  links: z.array(link),
})

const base = { title: 'T', links: [] }

describe('omitDefaults', () => {
  it('lascia fuori un valore uguale al default che nel file manca', () => {
    expect(omitDefaults(schema, base, { ...base, draft: false, size: 'small', tags: [] })).toEqual(base)
  })

  it('tiene un valore diverso dal default, e quello che nel file c’è già', () => {
    const next = { ...base, draft: true, size: 'large' }
    expect(omitDefaults(schema, base, next)).toEqual(next)
    const written = { ...base, draft: false, tags: [] }
    expect(omitDefaults(schema, { ...base, draft: true, tags: ['a'] }, written)).toEqual(written)
  })

  it('un sì/no facoltativo spento che nel file manca resta fuori, e uno che c’è si riscrive', () => {
    const optional = z.strictObject({ pinned: z.boolean().optional(), count: z.number().optional() })
    expect(omitDefaults(optional, {}, { pinned: false, count: 0 })).toEqual({ count: 0 })
    expect(omitDefaults(optional, {}, { pinned: true })).toEqual({ pinned: true })
    expect(omitDefaults(optional, { pinned: true }, { pinned: false })).toEqual({ pinned: false })
  })

  it('una lista vuota che nel file manca resta fuori se è facoltativa, e si scrive se è obbligatoria', () => {
    const lists = z.strictObject({ links: z.array(link), notes: z.array(z.string()).optional() })
    expect(omitDefaults(lists, {}, { links: [], notes: [] })).toEqual({ links: [] })
    expect(omitDefaults(lists, { links: [], notes: ['a'] }, { links: [], notes: [] })).toEqual({ links: [], notes: [] })
  })

  it('vale anche in un gruppo e negli elementi di una lista', () => {
    const current = { ...base, links: [{ label: 'A' }, { label: 'B', blank: true }] }
    const next = {
      title: 'T',
      main: { label: 'M', blank: false },
      links: [
        { label: 'A', blank: false },
        { label: 'B', blank: false },
        { label: 'C', blank: false },
      ],
    }
    expect(omitDefaults(schema, current, next)).toEqual({
      title: 'T',
      main: { label: 'M' },
      links: [{ label: 'A' }, { label: 'B', blank: false }, { label: 'C' }],
    })
    expect(omitDefaults(schema, {}, { links: [{ label: 'A', blank: false }] })).toEqual({ links: [{ label: 'A' }] })
  })

  it('vale in ogni posizione di una sequenza fissa, con lo schema della sua', () => {
    const fixed = z.strictObject({ pair: z.tuple([z.string(), link, link]) })
    const next = { pair: ['T', { label: 'A', blank: false }, { label: 'B', blank: false }] }
    expect(omitDefaults(fixed, { pair: ['T', { label: 'A' }, { label: 'B', blank: true }] }, next)).toEqual({
      pair: ['T', { label: 'A' }, { label: 'B', blank: false }],
    })
  })
})

describe('omitDefaults, un testo o una lista di testi', () => {
  const value = z.union([z.string(), z.array(z.string())])
  const specs = z.strictObject({
    specs: z.array(z.strictObject({ value })),
    notes: value.default(['None']),
    rows: z.array(value).default([]),
  })

  it('con le stesse righe resta la forma del file, con righe diverse arriva quella nuova', () => {
    const current = { specs: [{ value: ['One'] }, { value: 'One\n\nTwo\n' }], rows: [['One'], 'Two'] }
    const same = { specs: [{ value: 'One' }, { value: ['One', 'Two'] }], notes: 'None', rows: ['One', 'Two'] }
    expect(omitDefaults(specs, current, same)).toEqual(current)
    const next = { specs: [{ value: 'Two' }, { value: ['One', 'Three'] }], notes: 'Some', rows: [['One', 'Two']] }
    expect(omitDefaults(specs, current, next)).toEqual(next)
  })
})

describe('omitDefaults, un campo facoltativo vuoto nel file', () => {
  const value = z.union([z.string(), z.array(z.string())])
  const optional = z.strictObject({
    title: z.string().optional(),
    value: value.optional(),
    pair: z.tuple([z.string(), z.string()]).optional(),
    main: link.optional(),
    site: z.url().optional(),
    items: z.array(z.strictObject({ label: z.string(), eyebrow: z.string().optional() })).optional(),
  })

  it('lasciato vuoto resta com’era, nell’ordine del file', () => {
    const current = { value: [], main: { label: '', blank: false }, pair: ['', ''], title: '' }
    expect(omitDefaults(optional, current, {})).toEqual(current)
    expect(Object.keys(omitDefaults(optional, current, { title: 'T' }))).toEqual(['value', 'main', 'pair', 'title'])
    expect(omitDefaults(optional, { value: [''] }, {})).toEqual({ value: [''] })
  })

  it('uno che aveva un contenuto, svuotato, esce', () => {
    const current = { title: 'T', value: ['One', 'Two'], pair: ['A', ''], main: { label: '', blank: true } }
    expect(omitDefaults(optional, current, {})).toEqual({})
  })

  it('esce anche un valore che lo schema rifiuta, e una chiave che lo schema non ha', () => {
    expect(omitDefaults(optional, { site: '', title: null, legacy: '' }, {})).toEqual({})
  })

  it('in una lista resta all’elemento che lo aveva, anche se si sposta', () => {
    const [first, second, third] = [{ label: 'A', eyebrow: '' }, { label: 'B' }, { label: 'C', eyebrow: 'Text' }]
    const current = { items: [first, second, third] }
    const save = (...items: unknown[]) => omitDefaults(optional, current, { items }).items
    expect(save({ label: 'A' }, second, third)).toEqual([first, second, third])
    expect(save(second, third)).toEqual([second, third])
    expect(save(third, second, { label: 'A' })).toEqual([third, second, first])
    expect(save({ label: 'New' }, { label: 'A' }, second, third)).toEqual([{ label: 'New' }, first, second, third])
    expect(save({ label: 'Changed' }, second, { label: 'C' })).toEqual([
      { label: 'Changed', eyebrow: '' },
      second,
      { label: 'C' },
    ])
  })
})

describe('il salvataggio di una voce', () => {
  it('un testo facoltativo vuoto nel file resta, e uno svuotato esce', async () => {
    const source = "summary: '' # to be written\ntitle: Web\n"
    const { files, store } = memoryFiles({ 'content/services/web.yml': source })
    const save = (summary: string) => {
      const data = new FormData()
      const sha = gitBlobSha(files.get('content/services/web.yml') ?? '')
      const service = { collection: 'services', entry: 'web', lang: 'it', sha, 'content.title': 'Web' }
      for (const [name, value] of Object.entries({ ...service, 'content.summary': summary })) data.set(name, value)
      return saveEntry(collections, languages, store, data)
    }
    expect(await save('')).toMatchObject({ changed: false })
    expect(files.get('content/services/web.yml')).toBe(source)
    expect(await save('Fast sites')).toMatchObject({ changed: true })
    expect(files.get('content/services/web.yml')).toContain('Fast sites')
    expect(await save('')).toMatchObject({ changed: true })
    expect(files.get('content/services/web.yml')).toBe('title: Web\n')
  })

  it('un testo su più righe, che il browser manda con \\r\\n, non cambia il file', async () => {
    const source = 'title: Web\nsummary: |-\n  First line\n  Second line\n'
    const { files, store } = memoryFiles({ 'content/services/web.yml': source })
    const data = new FormData()
    const service = {
      collection: 'services',
      entry: 'web',
      lang: 'it',
      sha: gitBlobSha(source),
      'content.title': 'Web',
      'content.summary': 'First line\r\nSecond line',
    }
    for (const [name, value] of Object.entries(service)) data.set(name, value)
    expect(await saveEntry(collections, languages, store, data)).toMatchObject({ changed: false })
    data.set('content.summary', 'First line\r\nChanged line')
    await saveEntry(collections, languages, store, data)
    expect(files.get('content/services/web.yml')).toBe(source.replace('Second', 'Changed'))
  })

  it('una voce senza un campo con il default, salvata com’è, non cambia', async () => {
    const source = '---\ntitle: "Hello"\npubDate: 2026-01-01\n---\n\nFirst.\n'
    const { files, store } = memoryFiles({ 'content/posts/hello.md': source })
    const data = new FormData()
    const post = {
      collection: 'posts',
      entry: 'hello',
      lang: 'it',
      sha: gitBlobSha(source),
      'content.title': 'Hello',
      'content.pubDate': '2026-01-01',
      body: 'First.\n',
    }
    for (const [name, value] of Object.entries(post)) data.set(name, value)
    expect(await saveEntry(collections, languages, store, data)).toMatchObject({ changed: false })
    data.set('content.draft', 'true')
    await saveEntry(collections, languages, store, data)
    expect(files.get('content/posts/hello.md')).toBe(source.replace('01-01\n', '01-01\ndraft: true\n'))
  })
})

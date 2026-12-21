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
})

describe('il salvataggio di una voce', () => {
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

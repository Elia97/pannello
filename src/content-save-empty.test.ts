import { createReference } from 'astro/content/runtime'
import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { memoryFiles } from '../test/memory-store.ts'
import { definePanelCollections } from './collections.ts'
import { saveRequested } from './content-save.ts'
import { gitBlobSha } from './content-store.ts'

const reference = createReference()
const lines = z.union([z.string(), z.array(z.string())])

const collections = definePanelCollections({
  pages: {
    title: 'Pages',
    folder: 'c/pages',
    format: 'yaml',
    schema: z.strictObject({
      title: z.string(),
      author: reference('authors'),
      editor: reference('authors').optional(),
      readers: z.array(reference('authors')).optional(),
      hours: lines.optional(),
      summary: z.string().optional(),
      eyebrow: z.string().optional().default('News'),
      banner: z.strictObject({ visible: z.boolean().default(true) }).optional(),
      items: z
        .array(z.strictObject({ name: z.string(), link: reference('authors').optional(), hours: lines.optional() }))
        .optional(),
    }),
  },
  authors: { title: 'Authors', folder: 'c/authors', format: 'yaml', schema: z.strictObject({ title: z.string() }) },
})

const PAGE =
  "title: Home # kept\nauthor: ann\neyebrow: ''\nsummary: ''\nbanner:\n  visible: false\nitems:\n  - name: x\n"

async function save(values: Record<string, unknown>) {
  const { files, store } = memoryFiles({ 'c/pages/home.yml': PAGE, 'c/authors/ann.yml': 'title: Ann\n' })
  const edit = { collection: 'pages', entry: 'home', sha: gitBlobSha(PAGE), values }
  const saved = await saveRequested({ store, pages: {}, collections, languages: null }, { contents: [edit] })
  return { changed: saved[0]?.changed, text: files.get('c/pages/home.yml') }
}

describe('un valore vuoto in save_content', () => {
  it.each([
    { hours: '' },
    { hours: [] },
    { editor: '' },
    { editor: { id: '' } },
    { items: [{ name: 'x', link: '', hours: '' }] },
  ])('%j non lascia un null nel file', async (values) => {
    expect(await save(values)).toEqual({ changed: false, text: PAGE })
  })

  it.each([
    [{ author: '' }, '- author: Campo obbligatorio.'],
    [{ readers: ['ann', ''] }, '- readers.1: Campo obbligatorio.'],
  ])('%j è un errore dove una voce serve', async (values, message) => {
    await expect(save(values)).rejects.toThrow(message)
  })

  it.each([
    [{ banner: null }, 'banner:\n  visible: false\n'],
    [{ eyebrow: null }, "eyebrow: ''\n"],
    [{ summary: null }, "summary: ''\n"],
    [{ summary: '' }, ''],
  ])('%j toglie anche ciò che nel file è già vuoto', async (values, gone) => {
    expect(await save(values)).toEqual({ changed: gone !== '', text: PAGE.replace(gone, '') })
  })
})

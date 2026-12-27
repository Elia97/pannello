import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { memoryFiles } from '../test/memory-store.ts'
import { submit } from '../test/submit.ts'
import { gitBlobSha } from './content-store.ts'
import { readEntry } from './entry-document.ts'
import { listEntries } from './entry-list.ts'
import { describeField, describeObject } from './fields.ts'
import { formDataToValues, withDefaults } from './form-values.ts'
import { saveFile } from './save.ts'
import { fieldsOf } from './variants.ts'

const link = z.strictObject({
  label: z.string().min(1),
  newTab: z.boolean().default(true),
  size: z.enum(['small', 'large']).default('small'),
})

const schema = z.strictObject({
  title: z.string().min(1),
  featured: z.boolean().default(true),
  kicker: z.string().default('News').optional(),
  columns: z.number().default(3),
  opening: z.coerce.date().default(new Date('2026-03-01T15:00:00Z')),
  width: z.enum(['wide', 'narrow']).default('narrow'),
  tags: z.array(z.enum(['news', 'guide', 'case'])).default(['guide', 'news']),
  main: link.optional(),
  extra: z.strictObject({ note: z.string().optional(), visible: z.boolean().default(true) }).optional(),
  links: z.array(link).default([]),
  contact: z.strictObject({ phone: z.string(), day: z.string() }).default({ day: 'Monday', phone: '1' }),
})
const fields = describeObject(schema)

const DEFAULTS = {
  featured: true,
  kicker: 'News',
  columns: 3,
  opening: '2026-03-01',
  width: 'narrow',
  tags: ['guide', 'news'],
  links: [],
  contact: { day: 'Monday', phone: '1' },
}

function open(source: string) {
  const values = withDefaults(fields, readEntry(source, 'yaml').values)
  const { files, store } = memoryFiles({ 'a.yml': source })
  const save = async (next: Record<string, unknown> = values) => {
    const data = submit(next)
    data.set('sha', gitBlobSha(source))
    const { changed } = await saveFile(
      { store, collections: {}, languages: null },
      { file: 'a.yml', schema, format: 'yaml', lang: undefined },
      data,
    )
    return { changed, text: files.get('a.yml') }
  }
  return { values, save }
}

describe('withDefaults', () => {
  it('dà il default di ogni tipo di campo dove il file non lo ha', () => {
    expect(withDefaults(fields, { title: 'T' })).toEqual({ title: 'T', ...DEFAULTS })
  })

  it('tiene quello che nel file c’è, anche spento o vuoto', () => {
    const written = { ...DEFAULTS, title: 'T', featured: false, kicker: '', tags: [], columns: 0 }
    expect(withDefaults(fields, written)).toEqual(written)
  })

  it('riempie i gruppi e gli elementi che ci sono, e lascia vuoto un gruppo facoltativo che manca', () => {
    const { main, links } = withDefaults(fields, { main: { label: 'M' }, links: [{ label: 'A', newTab: false }] })
    expect(main).toEqual({ label: 'M', newTab: true, size: 'small' })
    expect(links).toEqual([{ label: 'A', newTab: false, size: 'small' }])
    expect(withDefaults(fields, {})).not.toHaveProperty('main')
  })

  it('un gruppo obbligatorio e l’elemento nuovo di una lista nascono con i default', () => {
    expect(withDefaults([describeField('main', link)], {})).toEqual({ main: { newTab: true, size: 'small' } })
    const list = describeField('phones', z.array(z.string().default('+39')))
    expect(list.kind === 'list' && withDefaults(fieldsOf(list.item, {}), {})).toEqual({ value: '+39' })
  })

  it('arriva anche agli elementi di una lista di liste', () => {
    const rows = describeObject(z.strictObject({ rows: z.array(z.tuple([z.string(), link])) }))
    expect(withDefaults(rows, { rows: [['A', { label: 'L', newTab: false }]] })).toEqual({
      rows: [['A', { label: 'L', newTab: false, size: 'small' }]],
    })
  })

  it('un valore di un altro tipo resta com’è', () => {
    expect(withDefaults(fields, { main: 'text', links: ['text'] })).toMatchObject({ main: 'text', links: ['text'] })
  })
})

describe('salvare un modulo aperto con i default', () => {
  it('senza cambiare niente non tocca il file', async () => {
    const source = 'title: T\nmain:\n  label: M\nlinks:\n  - label: A\n  - label: B\n    newTab: false\n'
    expect(await open(source).save()).toEqual({ changed: false, text: source })
  })

  it('spegnere un sì/no acceso di default scrive una riga sola, e riaperto resta spento', async () => {
    const { values, save } = open('title: T\n')
    const { text } = await save({ ...values, featured: false })
    expect(text).toBe('title: T\nfeatured: false\n')
    expect(open(text ?? '').values.featured).toBe(false)
  })

  it('un gruppo facoltativo si toglie svuotandone i testi, con gli altri campi al default', async () => {
    const { values, save } = open('title: T\nmain:\n  label: M\n')
    expect((await save({ ...values, main: { label: '', newTab: true, size: 'small' } })).text).toBe('title: T\n')
  })
})

describe('un gruppo facoltativo', () => {
  const groups = describeObject(
    z.strictObject({
      map: z.strictObject({ zoom: z.boolean().default(true), pins: z.boolean() }).optional(),
      card: z.strictObject({ link, open: z.boolean() }).optional(),
    }),
  )

  it('di soli sì/no c’è anche con i valori di default', () => {
    expect(formDataToValues(groups, submit({ map: { zoom: true } }))).toEqual({ map: { zoom: true, pins: false } })
  })

  it('c’è se ha del contenuto in un gruppo al suo interno, e non per i soli default di quello', () => {
    const inner = { newTab: true, size: 'small' }
    expect(formDataToValues(groups, submit({ card: { link: inner } }))).toEqual({})
    const written = { card: { link: { ...inner, label: 'L' } } }
    expect(formDataToValues(groups, submit(written))).toEqual({ card: { ...written.card, open: false } })
  })
})

describe('l’elenco delle voci', () => {
  it('una voce che non dice se è una bozza segue il default dello schema, come il modulo', async () => {
    const notes = z.strictObject({ title: z.string(), draft: z.boolean().default(true) })
    const definition = { title: 'Notes', folder: 'content/notes', format: 'yaml' as const, schema: notes }
    const { store } = memoryFiles({
      'content/notes/a.yml': 'title: A\n',
      'content/notes/b.yml': 'title: B\ndraft: false\n',
    })
    const drafts = (await listEntries(store, definition, undefined, null)).map(({ id, draft }) => [id, draft])
    expect(drafts).toEqual([
      ['a', true],
      ['b', false],
    ])
  })
})

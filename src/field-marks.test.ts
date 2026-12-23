import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { heroSchema, introSchema } from '../test/fixtures/sections.ts'
import { markFields, readMarks } from './field-marks.ts'
import { describeObject } from './fields.ts'

const names = (value: unknown) => readMarks(String(value)).names

describe('i campi marcati', () => {
  const marked = markFields(describeObject(heroSchema), {
    section: 'hero',
    title: 'Title',
    subtitle: 'First line\r\n\r\nSecond line',
    align: 'center',
    image: { src: '/hero.jpg' },
    buttons: [{ label: 'Go', url: '/contact' }],
    tags: ['one', 'two'],
  })

  it('ogni testo porta in coda il nome del suo campo, e tolto il segno torna com’era', () => {
    expect(readMarks(String(marked.title))).toEqual({ text: 'Title', names: ['content.title'] })
    const [button] = marked.buttons as { label: string; url: string }[]
    expect(names(button?.label)).toEqual(['content.buttons.0.label'])
    expect((marked.tags as string[]).flatMap(names)).toEqual(['content.tags.0.value', 'content.tags.1.value'])
  })

  it('un testo su più righe porta il segno su ogni riga scritta', () => {
    const lines = String(marked.subtitle).split('\r\n')
    expect(lines.map(names)).toEqual([['content.subtitle'], [], ['content.subtitle']])
    expect(readMarks(String(marked.subtitle)).names).toEqual(['content.subtitle'])
  })

  it('ogni posizione di una sequenza fissa porta il suo nome', () => {
    const fields = describeObject(
      z.strictObject({ lines: z.tuple([z.string(), z.number(), z.strictObject({ label: z.string() })]) }),
    )
    const [first, second, third] = markFields(fields, { lines: ['One', 2, { label: 'Three' }] }).lines as unknown[]
    expect(names(first)).toEqual(['content.lines.0'])
    expect(second).toBe(2)
    expect(names((third as { label: string }).label)).toEqual(['content.lines.2.label'])
  })

  it('un testo o una lista di testi porta su ogni riga il nome del campo, che è uno solo', () => {
    const value = z.union([z.string(), z.array(z.string())])
    const fields = describeObject(z.strictObject({ size: value, sizes: value }))
    const { size, sizes } = markFields(fields, { size: 'One', sizes: ['One', 'Two'] })
    expect(names(size)).toEqual(['content.size'])
    expect((sizes as string[]).map(names)).toEqual([['content.sizes'], ['content.sizes']])
  })

  it('non marca indirizzi, scelte, valori fissi e immagini', () => {
    const [button] = marked.buttons as { url: string }[]
    expect([marked.section, marked.align, marked.image, button?.url]).toEqual([
      'hero',
      'center',
      { src: '/hero.jpg' },
      '/contact',
    ])
    const photo = { src: '/a.jpg', alt: 'A cat' }
    expect(markFields(describeObject(introSchema), { section: 'intro', body: 'B', photo }).photo).toBe(photo)
  })

  it('lascia fuori i campi che mancano, e toglie anche un segno tagliato a metà', () => {
    expect(markFields(describeObject(heroSchema), { title: 'T' })).not.toHaveProperty('subtitle')
    const cut = String(marked.title).slice(0, 20)
    expect(readMarks(cut).text).toBe('Title')
  })
})

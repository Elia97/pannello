import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { heroSchema } from '../test/fixtures/sections.ts'
import { describeField, describeObject, formDataToValues } from './fields.ts'

describe('describeObject', () => {
  it('ricava dallo schema campi, etichette e vincoli', () => {
    const fields = describeObject(heroSchema)
    expect(fields.map((field) => [field.key, field.kind, field.label, field.required])).toEqual([
      ['section', 'fixed', 'section', true],
      ['eyebrow', 'text', 'Eyebrow', false],
      ['title', 'text', 'Title', true],
      ['subtitle', 'textarea', 'Subtitle', false],
      ['align', 'choice', 'Alignment', false],
      ['image', 'group', 'Background', false],
      ['buttons', 'list', 'Buttons', true],
      ['tags', 'list', 'tags', false],
    ])
    expect(fields.find((field) => field.key === 'title')).toMatchObject({ minLength: 1, maxLength: 80 })
    expect(fields.find((field) => field.key === 'align')).toMatchObject({ options: ['start', 'center'] })
    expect(fields.find((field) => field.key === 'image')).toMatchObject({
      fields: [{ key: 'src', kind: 'image', label: 'Immagine', required: true }],
    })
    expect(fields.find((field) => field.key === 'buttons')).toMatchObject({
      max: 2,
      item: [
        { key: 'label', kind: 'text', label: 'Button text' },
        { key: 'url', kind: 'text', label: 'Link', hint: 'A site path, an anchor or a full URL' },
      ],
    })
    expect(fields.find((field) => field.key === 'tags')).toMatchObject({ item: [{ key: 'value', kind: 'text' }] })
    expect(fields.find((field) => field.key === 'tags')).not.toHaveProperty('max')
  })

  it('una data e un sì/no, come li scrive gen:collection per un documento', () => {
    expect(describeField('pubDate', z.coerce.date().meta({ label: 'Published on' }))).toEqual({
      key: 'pubDate',
      label: 'Published on',
      required: true,
      kind: 'date',
    })
    expect(describeField('draft', z.boolean().default(false))).toMatchObject({ kind: 'toggle', required: true })
  })

  it('si ferma su un tipo che il pannello non sa ancora rendere', () => {
    expect(() => describeField('count', z.number())).toThrow('unsupported schema type "number" at "count"')
  })
})

describe('formDataToValues', () => {
  it('ricostruisce l’oggetto in ordine di indice, tralasciando i facoltativi vuoti', () => {
    const data = new FormData()
    data.set('content.title', 'Title')
    data.set('content.eyebrow', '')
    data.set('content.buttons.1.label', 'Second')
    data.set('content.buttons.1.url', '/b')
    data.set('content.buttons.0.label', 'First')
    data.set('content.buttons.0.url', '/a')
    data.set('content.image.src', '')
    data.set('content.tags.0.value', 'news')
    data.set('content.tags.1', 'broken')
    data.set('sha', 'ignored')
    data.set('content.upload', new Blob(['x']))
    expect(formDataToValues(describeObject(heroSchema), data)).toEqual({
      section: 'hero',
      title: 'Title',
      buttons: [
        { label: 'First', url: '/a' },
        { label: 'Second', url: '/b' },
      ],
      tags: ['news', undefined],
    })
  })

  it('tiene un gruppo facoltativo con del testo e dà una lista vuota senza elementi', () => {
    const data = new FormData()
    data.set('content.image.src', '/hero.jpg')
    data.set('content.buttons', 'not-a-list')
    expect(formDataToValues(describeObject(heroSchema), data)).toEqual({
      section: 'hero',
      image: { src: '/hero.jpg' },
      buttons: [],
      tags: [],
    })
  })

  it('un sì/no spuntato è true, uno non spuntato false', () => {
    const fields = [describeField('draft', z.boolean()), describeField('pubDate', z.coerce.date())]
    const data = new FormData()
    data.set('content.pubDate', '2026-02-01')
    expect(formDataToValues(fields, data)).toEqual({ draft: false, pubDate: '2026-02-01' })
    data.set('content.draft', 'true')
    expect(formDataToValues(fields, data)).toEqual({ draft: true, pubDate: '2026-02-01' })
  })

  it('lo stesso schema rifiuta lato server un collegamento javascript:', () => {
    const result = heroSchema.safeParse({
      section: 'hero',
      title: 'Title',
      buttons: [{ label: 'X', url: 'javascript:alert(1)' }],
    })
    expect(result.success).toBe(false)
  })
})

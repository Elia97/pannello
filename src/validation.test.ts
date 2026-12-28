import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { heroSchema } from '../test/fixtures/sections.ts'
import { fieldName, validateContent } from './validation.ts'

const schema = z.strictObject({
  name: z.string(),
  title: z.string().min(1),
  code: z.string().min(3).max(4),
  tags: z.array(z.string()).min(1).max(1),
  kind: z.enum(['a', 'b']),
  count: z.number(),
  link: z.string().refine((value) => value.startsWith('/')),
  size: z.number().min(2),
})

describe('validateContent', () => {
  it('dà i valori validati', () => {
    const values = { section: 'hero', title: 'Title' }
    expect(validateContent(heroSchema, values)).toEqual({ success: true, data: { ...values, buttons: [] } })
  })

  it('mette un messaggio italiano sul nome di ogni campo che lo schema rifiuta', () => {
    const result = validateContent(schema, {
      title: '',
      code: 'x',
      tags: ['a', 'b'],
      kind: 'c',
      count: 'one',
      link: 'x',
      size: 1,
      extra: true,
    })
    expect(result).toEqual({
      success: false,
      errors: {
        'content.name': 'Campo obbligatorio.',
        'content.title': 'Campo obbligatorio.',
        'content.code': 'Almeno 3 caratteri.',
        'content.tags': 'Al massimo un elemento.',
        'content.kind': 'Scegli una delle opzioni.',
        'content.count': 'Scrivi un numero.',
        'content.link': 'Valore non valido.',
        'content.size': 'Almeno 2.',
        'content.extra': 'Lo schema non ha questo campo.',
      },
    })
  })

  it('i limiti superiori e inferiori di testi e liste, e il primo errore di un campo', () => {
    const result = validateContent(schema.pick({ code: true, tags: true }), { code: 'xxxxx', tags: [] })
    expect(result).toEqual({
      success: false,
      errors: { 'content.code': 'Al massimo 4 caratteri.', 'content.tags': 'Almeno un elemento.' },
    })
  })

  it('un errore dentro una lista porta l’indice nel nome', () => {
    const result = validateContent(heroSchema, { section: 'hero', title: 'T', buttons: [{ label: '', url: '/' }] })
    expect(result).toEqual({ success: false, errors: { 'content.buttons.0.label': 'Campo obbligatorio.' } })
  })
})

describe('validateContent, un testo o una lista di testi', () => {
  it('senza valore è un campo obbligatorio, e un valore sbagliato tiene il messaggio della sua forma', () => {
    const value = z.union([z.string().max(5), z.array(z.string().max(5))])
    const result = validateContent(z.strictObject({ empty: value, text: value, list: value, other: value }), {
      text: 'Too long',
      list: ['One', 'Too long'],
      other: 3,
    })
    expect(result).toEqual({
      success: false,
      errors: {
        'content.empty': 'Campo obbligatorio.',
        'content.text': 'Al massimo 5 caratteri.',
        'content.list.1': 'Al massimo 5 caratteri.',
        'content.other': 'Input non valido',
      },
    })
  })
})

describe('validateContent, numeri e indirizzi', () => {
  it('i numeri, interi e con i limiti esclusi, e gli indirizzi web ed email', () => {
    const numbers = z.strictObject({
      order: z.number().int(),
      top: z.number().max(5),
      above: z.number().gt(0),
      below: z.number().lt(10),
      even: z.number().multipleOf(2),
      site: z.url(),
      mail: z.email(),
      phone: z.e164(),
      since: z.date().min(new Date('2026-01-01')),
    })
    const result = validateContent(numbers, {
      order: 1.5,
      top: 6,
      above: 0,
      below: 10,
      even: 3,
      site: 'not a url',
      mail: 'nobody',
      phone: 'x',
      since: new Date('2025-01-01'),
    })
    expect(result).toEqual({
      success: false,
      errors: {
        'content.order': 'Scrivi un numero intero.',
        'content.top': 'Al massimo 5.',
        'content.above': 'Più di 0.',
        'content.below': 'Meno di 10.',
        'content.even': expect.stringMatching(/multiplo di 2/),
        'content.site': 'Scrivi un indirizzo web completo, come https://esempio.it.',
        'content.mail': 'Scrivi un indirizzo email, come nome@esempio.it.',
        'content.phone': expect.stringMatching(/^Input non valido/),
        'content.since': expect.stringMatching(/^Troppo piccolo/),
      },
    })
  })
})

describe('fieldName', () => {
  it('compone il nome del campo dal percorso', () => {
    expect(fieldName(['buttons', 0, 'label'])).toBe('content.buttons.0.label')
    expect(fieldName([])).toBe('content')
  })
})

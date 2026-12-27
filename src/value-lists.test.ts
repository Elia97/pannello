import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { submitForm } from '../test/submit.ts'
import { errorsByControl } from './control-errors.ts'
import { markFields, readMarks } from './field-marks.ts'
import { describeObject } from './fields.ts'
import { formDataToValues, withDefaults } from './form-values.ts'

const objects = z.array(z.strictObject({ value: z.string().min(1).default('0') }))
const values = z.array(z.string().min(1).default('0'))
const block = z.strictObject({ type: z.literal('stats'), objects, values })

const fields = describeObject(
  z.strictObject({ objects, values, blocks: z.array(z.discriminatedUnion('type', [block])) }),
)
const lists = { objects: [{ value: '42' }], values: ['42'] }
const content = { ...lists, blocks: [{ type: 'stats', ...lists }] }

describe('una lista di oggetti con il solo campo value, accanto a una di valori', () => {
  it('dal modulo torna com’era, da sola e dentro un blocco, e i campi hanno gli stessi nomi', () => {
    const data = submitForm(fields, content)
    expect([...data.keys()]).toEqual([
      'content.objects.0.value',
      'content.values.0.value',
      'content.blocks.0.type',
      'content.blocks.0.objects.0.value',
      'content.blocks.0.values.0.value',
    ])
    expect(formDataToValues(fields, data)).toEqual(content)
  })

  it('un elemento vuoto prende il default del suo campo', () => {
    expect(withDefaults(fields, { objects: [{}], values: [undefined] })).toMatchObject({
      objects: [{ value: '0' }],
      values: ['0'],
    })
  })

  it('l’errore sta sul campo dell’elemento', () => {
    const errors = { 'content.objects.0.value': 'a', 'content.values.0': 'b', 'content.blocks.0.objects.0.value': 'c' }
    expect(errorsByControl(fields, content, errors)).toEqual({
      'content.objects.0.value': 'a',
      'content.values.0.value': 'b',
      'content.blocks.0.objects.0.value': 'c',
    })
  })

  it('nel canvas il testo porta il nome del suo campo', () => {
    const marked = markFields(fields, content) as typeof content
    expect(readMarks(String(marked.objects[0]?.value)).names).toEqual(['content.objects.0.value'])
    expect(readMarks(String(marked.values[0])).names).toEqual(['content.values.0.value'])
  })
})

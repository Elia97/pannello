import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { languages } from '../test/fixtures/sections.ts'
import { describeObject } from './fields.ts'
import { languageFields } from './language-fields.ts'

const labels = (schema: z.ZodObject) => languageFields(describeObject(schema), languages).map(({ label }) => label)

describe('languageFields', () => {
  it('un campo per lingua prende il nome della lingua, se non ha un’etichetta sua', () => {
    expect(labels(z.strictObject({ it: z.string(), en: z.string().meta({ label: 'Text' }) }))).toEqual([
      'Italiano',
      'Text',
    ])
  })

  it('fuori da un testo tradotto i nomi restano quelli', () => {
    expect(labels(z.strictObject({ it: z.string(), size: z.string() }))).toEqual(['it', 'size'])
  })
})

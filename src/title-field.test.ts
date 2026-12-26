import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { reference } from '../test/fixtures/references.ts'
import { collections, languages } from '../test/fixtures/sections.ts'
import { memoryFiles } from '../test/memory-store.ts'
import { entryTitle, listEntries } from './entry-list.ts'
import { describeObject } from './fields.ts'
import { fillReferences } from './references.ts'

describe('titleField', () => {
  it('l’elenco e i riferimenti mostrano quel campo, anche tradotto, e se è vuoto il title o l’indirizzo', async () => {
    const name = z.strictObject({ it: z.string(), en: z.string() })
    const partners = {
      ...collections.services,
      folder: 'c/partners',
      schema: z.strictObject({ name, title: z.string().optional() }),
      titleField: 'name',
    }
    const { store } = memoryFiles({
      'c/partners/bank.yml': 'name: { it: Banca, en: Bank }\ntitle: Other\n',
      'c/partners/blank.yml': 'name: { it: " ", en: Bank }\n',
      'c/partners/town.yml': 'title: Town\n',
    })
    const listed = await listEntries(store, partners, 'it', languages)
    expect(listed.map(({ id, title }) => [id, title])).toEqual([
      ['bank', 'Banca'],
      ['blank', 'blank'],
      ['town', 'Town'],
    ])
    expect(entryTitle('name: Banca\n', partners, null, 'bank')).toBe('Banca')
    const place = z.strictObject({ partner: reference('partners') })
    const [field] = await fillReferences({ store, collections: { partners }, languages }, describeObject(place), 'it')
    expect(field).toMatchObject({ entries: [{ title: 'Banca' }, { title: 'blank' }, { title: 'Town' }] })
  })
})

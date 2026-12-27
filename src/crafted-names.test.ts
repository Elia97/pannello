import { afterEach, describe, expect, it } from 'vitest'

import { collections, heroSchema, languages, pages } from '../test/fixtures/sections.ts'
import { memoryFiles } from '../test/memory-store.ts'
import { submit } from '../test/submit.ts'
import { gitBlobSha } from './content-store.ts'
import { describeObject } from './fields.ts'
import { formDataToValues } from './form-values.ts'
import { saveSection } from './save.ts'

const PATH = 'test/fixtures/hero.yml'
const SOURCE = 'section: hero\ntitle: Old title\n'

const NAMES = [
  'content.__proto__',
  'content.__proto__.polluted',
  'content.image.__proto__.polluted',
  'content.tags.__proto__.polluted',
  'content.constructor.prototype.polluted',
]

afterEach(() => {
  Reflect.deleteProperty(Object.prototype, 'polluted')
})

describe('un nome di campo costruito a mano', () => {
  it.each(NAMES)('%s non arriva né ai valori né a Object.prototype', (name) => {
    const fields = describeObject(heroSchema)
    const data = submit({ title: 'Title' })
    const plain = formDataToValues(fields, data)
    data.set(name, 'x')
    expect(formDataToValues(fields, data)).toEqual(plain)
    expect(Object.hasOwn(Object.prototype, 'polluted')).toBe(false)
  })

  it('si salva come se non ci fosse, e nel file non c’è niente di più', async () => {
    const { files, store } = memoryFiles({ [PATH]: SOURCE })
    const data = submit({ title: 'New title' })
    for (const name of NAMES) data.set(name, 'x')
    const target = { page: 'homepage', section: 'hero', lang: 'it', sha: gitBlobSha(SOURCE) }
    for (const [name, value] of Object.entries(target)) data.set(name, value)
    await saveSection(pages, collections, languages, store, data)
    expect(files.get(PATH)).toBe('section: hero\ntitle: New title\n')
    expect(Object.hasOwn(Object.prototype, 'polluted')).toBe(false)
  })
})

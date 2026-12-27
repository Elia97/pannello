import { describe, expect, it } from 'vitest'

import { mediaSchema, STORY, storySchema, VIDEO } from '../test/fixtures/stories.ts'
import { memoryFiles } from '../test/memory-store.ts'
import { submitForm } from '../test/submit.ts'
import { definePanelCollections } from './collections.ts'
import { gitBlobSha } from './content-store.ts'
import { readEntry } from './entry-document.ts'
import { describeObject } from './fields.ts'
import { saveFile } from './save.ts'
import { omitDefaults } from './schema-defaults.ts'

type Block = Record<string, unknown>
interface Story extends Record<string, unknown> {
  blocks: Block[]
}

const collections = definePanelCollections({
  categories: {
    title: 'Categories',
    folder: 'c/categories',
    format: 'yaml',
    schema: storySchema.pick({ title: true }),
  },
  stories: { title: 'Stories', folder: 'c/stories', format: 'yaml', schema: storySchema },
})
const fields = describeObject(storySchema)

async function save(change: (story: Story) => Partial<Story> = () => ({}), source = STORY) {
  const { files, store } = memoryFiles({ 'c/stories/launch.yml': source, 'c/categories/news.yml': 'title: News\n' })
  const story = readEntry(source, 'yaml').values as Story
  const data = submitForm(fields, { ...story, ...change(story) })
  data.set('sha', gitBlobSha(source))
  const target = { file: 'c/stories/launch.yml', schema: storySchema, format: 'yaml' as const, lang: undefined }
  const { changed } = await saveFile({ store, collections, languages: null }, target, data)
  const text = files.get('c/stories/launch.yml') ?? ''
  return { changed, text, story: readEntry(text, 'yaml').values as Story }
}

const [hero, text, gallery] = (readEntry(STORY, 'yaml').values as Story).blocks as [Block, Block, Block]

describe('salvare una voce con i blocchi', () => {
  it('senza cambiarla non tocca il file', async () => {
    expect(await save()).toMatchObject({ changed: false, text: STORY })
  })

  it('un blocco spostato resta com’era, con i suoi campi vuoti e senza i default', async () => {
    const { story, text: written } = await save(({ blocks: [first, second, third] }) => ({
      blocks: [third, first, second] as Block[],
    }))
    expect(story.blocks).toEqual([gallery, hero, text])
    expect(written).toContain('heading: "Launch day" # kept')
    expect(written).toMatch(/^title: Launch\ncover:\n {2}kind: photo # kept\n/)
  })

  it('un blocco spostato e cambiato insieme tiene com’erano le voci che non cambiano', async () => {
    const [photo, video] = gallery.items as [Block, Block]
    const added = { kind: 'photo', src: '/new.jpg', alt: 'New' }
    const { text: written } = await save(() => ({
      blocks: [{ ...gallery, items: [video, photo, added] }, { ...text, body: 'New' }, hero] as Block[],
    }))
    expect(written).toContain(`  - type: gallery\n    items:\n      - src: ${VIDEO}\n        kind: video\n`)
    expect(written).toContain("  - type: text\n    eyebrow: ''\n    items: [ One, Two ]\n")
    expect(written).toMatch(/heading: "Launch day" # kept\n$/)
  })

  it('di due blocchi dello stesso tipo, tolto il primo, quello cambiato si confronta con sé stesso', () => {
    const quote = (body: string, rest = {}) => ({ type: 'text', body, category: 'news', ...rest })
    const written = [quote('One'), quote('Two', { category: 'work', items: [] })]
    const changed = [quote('Changed', { category: 'work', items: [] })]
    expect(omitDefaults(storySchema, { blocks: written }, { blocks: changed }).blocks).toEqual(changed)
  })

  it('un blocco aggiunto ha solo i campi del suo tipo scritti a mano, e uno tolto esce', async () => {
    const added = { eyebrow: '', body: 'New', category: 'news', type: 'text' }
    const { story, text: written } = await save(() => ({ blocks: [added, hero, text] }))
    expect(story.blocks).toEqual([{ type: 'text', body: 'New', category: 'news' }, hero, text])
    expect(written).toContain('blocks:\n  - type: text\n    body: New\n    category: news\n  - type: hero\n')
  })

  it('dentro un blocco le foto e i video si aggiungono, si spostano e si tolgono', async () => {
    const [photo, video] = gallery.items as [Block, Block]
    const dog = { kind: 'video', src: VIDEO, title: 'Another' }
    const { story } = await save(() => ({ blocks: [hero, { type: 'gallery', items: [video, dog, photo] }] }))
    expect(story.blocks).toEqual([hero, { type: 'gallery', items: [video, dog, photo] }])
  })

  it('un blocco nuovo al posto di uno tolto scrive anche la sua lista vuota', async () => {
    const { text: written } = await save(() => ({ blocks: [hero, { type: 'gallery', items: [] }, gallery] }))
    expect(written).toContain('  - type: gallery\n    items: []\n')
  })

  it('una voce citata da un blocco che non c’è ferma il salvataggio', async () => {
    const quoting = { ...text, category: 'gone' }
    await expect(save(() => ({ blocks: [hero, quoting] }))).rejects.toThrow('Il contenuto non è valido')
  })
})

describe('salvare un campo di un tipo fra più', () => {
  it('un contenuto rimasto senza il suo tipo ferma il salvataggio invece di sparire', async () => {
    const untyped = STORY.replace('  kind: photo # kept\n', '')
    const submitted = save(({ cover }) => ({ title: 'New', cover: { ...(cover as Block), kind: '?' } }), untyped)
    await expect(submitted).rejects.toThrow('Il contenuto non è valido')
  })

  it('un campo che cambia tipo tiene solo i campi del tipo scelto, e senza un tipo esce', async () => {
    const cover = { kind: 'video', src: VIDEO, title: 'The launch' }
    const changed = await save(() => ({ cover }))
    expect(changed.story.cover).toEqual(cover)
    expect(changed.text).toContain('kind: video # kept')
    expect((await save(() => ({ cover: { kind: '' } }))).text).toBe(STORY.replace(/cover:\n(?: {2}.*\n)+/, ''))
  })
})

describe('omitDefaults, i blocchi', () => {
  it('un blocco che cambia tipo non eredita i campi vuoti di quello di prima', () => {
    const cover = storySchema.pick({ cover: true })
    const written = { cover: { kind: 'video', src: VIDEO, title: 'T', alt: '' } }
    const photo = { cover: { kind: 'photo', src: '/a.jpg', alt: 'A' } }
    expect(omitDefaults(cover, written, photo)).toEqual(photo)
    const kept = { cover: { kind: 'video', src: VIDEO, title: 'New' } }
    expect(omitDefaults(cover, written, kept)).toEqual({ cover: { ...kept.cover, alt: '' } })
  })

  it('un campo con un default che nel file manca non si scrive', () => {
    const byDefault = storySchema.extend({ cover: mediaSchema.default({ kind: 'photo', src: '/a.jpg', alt: 'A' }) })
    const values = { title: 'T', cover: { src: '/a.jpg', alt: 'A', kind: 'photo' }, blocks: [] }
    expect(omitDefaults(byDefault, { title: 'T', blocks: [] }, values)).toEqual({ title: 'T', blocks: [] })
  })
})

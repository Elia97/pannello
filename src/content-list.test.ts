import { InMemoryTransport } from '@modelcontextprotocol/server'
import { z } from 'astro/zod'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { collections, languages, pages } from '../test/fixtures/sections.ts'
import { memoryFiles } from '../test/memory-store.ts'
import { definePanelCollections } from './collections.ts'
import { type ConnectorSource, connectorServer } from './connector-tools.ts'
import { summarizeContent } from './content-list.ts'
import { definePanelPages } from './sections.ts'

const post = (title: string, draft = false) => `---\ntitle: ${title}\npubDate: 2026-12-28\ndraft: ${draft}\n---\nText\n`

afterEach(() => {
  vi.restoreAllMocks()
})

describe('summarizeContent', () => {
  it('elenca pagine, sezioni, voci e lingue, con le bozze di ciascuna lingua', async () => {
    const { store } = memoryFiles({
      'content/services/web.yml': 'title: Siti web\n',
      'content/services/en/web.yml': 'title: Websites\n',
      'content/services/en/seo.yml': 'title: SEO\n',
      'content/posts/hello.md': post('Ciao'),
      'content/posts/en/hello.md': post('Hello', true),
      'content/posts/draft.md': post('Bozza', true),
    })
    const english = { default: 'it', all: ['en', 'it'] }
    expect(await summarizeContent({ store, pages, collections, languages: english })).toEqual({
      languages: english,
      pages: [
        { id: 'homepage', title: 'Homepage', sections: [{ id: 'hero', title: 'Hero' }] },
        { id: 'contact', title: 'Contact', sections: [{ id: 'intro', title: 'Intro' }] },
      ],
      collections: [
        {
          id: 'services',
          title: 'Services',
          entries: [
            { id: 'web', title: 'Siti web', languages: ['it', 'en'] },
            { id: 'seo', title: 'SEO', languages: ['en'] },
          ],
        },
        {
          id: 'posts',
          title: 'Posts',
          entries: [
            { id: 'hello', title: 'Ciao', languages: ['it', 'en'], draft: ['en'] },
            { id: 'draft', title: 'Bozza', languages: ['it'], draft: true },
          ],
        },
      ],
    })
  })

  it('dice dove le traduzioni stanno in un file solo, e senza lingue non ne parla', async () => {
    const translated = z.strictObject({ title: z.strictObject({ it: z.string(), en: z.string() }) })
    const single = {
      pages: definePanelPages({
        home: {
          title: 'Home',
          sections: { hero: { title: 'Hero', file: 'h.yml', schema: translated, singleFile: true } },
        },
      }),
      collections: definePanelCollections({
        places: { title: 'Places', folder: 'places', format: 'yaml', schema: translated, singleFile: true },
      }),
    }
    const { store } = memoryFiles({ 'places/hall.yml': 'title:\n  it: Sala\n  en: Hall\n' })
    const entries = [{ id: 'hall', title: 'Sala' }]
    expect(await summarizeContent({ store, ...single, languages })).toMatchObject({
      pages: [{ sections: [{ id: 'hero', singleFile: true }] }],
      collections: [{ id: 'places', singleFile: true, entries }],
    })
    const { store: plain } = memoryFiles({ 'content/services/web.yml': 'title: Web\n' })
    const summary = await summarizeContent({ store: plain, pages, collections, languages: null })
    expect(summary.languages).toBeNull()
    expect(summary.collections[0]?.entries).toEqual([{ id: 'web', title: 'Web' }])
  })
})

async function callTool(source: ConnectorSource) {
  const [client, server] = InMemoryTransport.createLinkedPair()
  const answers: Record<string, unknown>[] = []
  client.onmessage = (message) => void answers.push(message as Record<string, unknown>)
  await connectorServer(source).connect(server)
  await client.start()
  const clientInfo = { name: 'test', version: '1.0.0' }
  const initialize = { protocolVersion: '2025-11-25', capabilities: {}, clientInfo }
  await client.send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: initialize })
  await client.send({ jsonrpc: '2.0', method: 'notifications/initialized' })
  await client.send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'list_content', arguments: {} } })
  await vi.waitFor(() => expect(answers).toHaveLength(2))
  return answers[1]?.result as { isError?: boolean; content: { text: string }[] }
}

describe('list_content', () => {
  it('risponde con l’elenco in JSON', async () => {
    const { store } = memoryFiles({ 'content/services/web.yml': 'title: Web\n' })
    const result = await callTool({ store, pages, collections, languages })
    expect(result.isError).toBeUndefined()
    expect(JSON.parse(result.content[0]?.text ?? '')).toMatchObject({ languages: { default: 'it' } })
  })

  it('un errore resta nel log, e a Claude arriva un messaggio generico', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { store } = memoryFiles()
    const broken = { ...store, list: () => Promise.reject(new Error('token leaked in message')) }
    const result = await callTool({ store: broken, pages, collections, languages })
    expect(result.isError).toBe(true)
    expect(JSON.stringify(result)).not.toContain('token')
    expect(log).toHaveBeenCalled()
  })

  it('senza un archivio dice che il pannello non è attivo', async () => {
    const result = await callTool({ store: undefined, pages, collections, languages })
    expect(result).toMatchObject({ isError: true, content: [{ text: 'Il pannello non è attivo qui.' }] })
  })
})

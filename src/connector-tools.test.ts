import { describe, expect, it } from 'vitest'

import { callTool, PANEL_URL } from '../test/call-tool.ts'
import { contentSource } from '../test/content-source.ts'
import type { ContentStore } from './content-store.ts'

describe('preview_status', () => {
  const status = async (preview?: ContentStore['preview']) => {
    const source = contentSource()
    const store = { ...source.store, ...(preview && { preview }) }
    return JSON.parse((await callTool({ ...source, store }, 'preview_status')).content[0]?.text ?? '')
  }

  it('dà lo stato dell’anteprima e l’indirizzo del pannello', async () => {
    const url = 'https://preview.example'
    expect(await status(async () => ({ state: 'ready', url }))).toEqual({ state: 'ready', url, panel: PANEL_URL })
    expect(await status(async () => ({ state: 'pending' }))).toEqual({ state: 'pending', panel: PANEL_URL })
  })

  it('senza modifiche da pubblicare, o in locale, non c’è un’anteprima', async () => {
    expect(await status(async () => undefined)).toEqual({ state: 'none', panel: PANEL_URL })
    expect(await status()).toEqual({ state: 'none', panel: PANEL_URL })
  })
})

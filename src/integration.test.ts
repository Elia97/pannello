import { describe, expect, it, vi } from 'vitest'

import panel, { panelLanguages, sectionsModule } from './integration.ts'

function setup(options: Parameters<typeof panel>[0], site?: string, i18n?: unknown) {
  const injectRoute = vi.fn()
  const updateConfig = vi.fn()
  const hook = panel(options).hooks['astro:config:setup'] as (params: unknown) => void
  hook({ config: { root: new URL('file:///site/'), site, i18n }, injectRoute, updateConfig })
  return { injectRoute, updateConfig }
}

describe('panel', () => {
  it('inietta la pagina a richiesta e porta le sezioni del sito nel modulo virtuale', async () => {
    const { injectRoute, updateConfig } = setup({ pages: './src/panel.ts' })
    expect(injectRoute).toHaveBeenCalledWith({
      pattern: '/pannello',
      entrypoint: '@elia97/pannello/page.astro',
      prerender: false,
    })
    expect(injectRoute).toHaveBeenCalledWith({
      pattern: '/pannello/accesso',
      entrypoint: '@elia97/pannello/login.astro',
      prerender: false,
    })
    const { vite } = updateConfig.mock.calls[0]?.[0] ?? {}
    expect(vite.ssr.noExternal).toEqual(['@elia97/pannello'])
    const plugin = vite.plugins[0]
    expect(plugin.resolveId('virtual:pannello/sections')).toBe('\0virtual:pannello/sections')
    expect(plugin.resolveId('other')).toBeUndefined()
    expect(plugin.load('\0virtual:pannello/sections')).toBe(
      'export { pages } from "/site/src/panel.ts?pannello-registry"\nexport const collections = {}\nexport const route = "/pannello"\nexport const site = null\nexport const languages = null\nexport const theme = {"accent":"#171717","accentForeground":"#ffffff","accentText":"#171717","accentSoft":"#e8e8e8","accentRing":"#171717","logo":null,"name":null,"initials":null}\nexport const hasCanvas = false\n',
    )
    expect(plugin.load('other')).toBeUndefined()
  })

  it('accetta un percorso assoluto, un indirizzo diverso, il sito per il link d’accesso e le lingue di i18n', () => {
    const i18n = { defaultLocale: 'it', locales: ['it', { path: 'english', codes: ['en', 'en-US'] }] }
    const { injectRoute, updateConfig } = setup(
      { pages: '/abs/panel.ts', collections: './src/collections.ts', route: '/admin' },
      'https://site.example',
      i18n,
    )
    expect(injectRoute).toHaveBeenCalledWith(expect.objectContaining({ pattern: '/admin' }))
    expect(injectRoute).toHaveBeenCalledWith(expect.objectContaining({ pattern: '/admin/accesso' }))
    const module = updateConfig.mock.calls[0]?.[0].vite.plugins[0].load('\0virtual:pannello/sections')
    expect(module).toContain('"/abs/panel.ts?pannello-registry"')
    expect(module).toContain('export { collections } from "/site/src/collections.ts?pannello-registry"')
    expect(module).toContain('export const site = "https://site.example"')
    expect(module).toContain('export const languages = {"default":"it","all":["it","english"]}')
    expect(sectionsModule({ pages: '/x.ts', route: '/p' }).name).toBe('pannello:sections')
  })

  it('porta nel modulo virtuale l’accento, il logo e il nome, o l’host del sito', () => {
    const { updateConfig } = setup({ pages: './p.ts', accent: '#fde047', logo: '/logo.svg' }, 'https://studio.example')
    const module = updateConfig.mock.calls[0]?.[0].vite.plugins[0].load('\0virtual:pannello/sections')
    expect(module).toContain(
      'export const theme = {"accent":"#fde047","accentForeground":"#000000","accentText":"#000000","accentSoft":"#fffced","accentRing":"#000000","logo":"/logo.svg","name":"studio.example","initials":"S"}',
    )
  })

  it('ferma la configurazione con un accento che non è un colore esadecimale', () => {
    expect(() => setup({ pages: './p.ts', accent: 'orange' })).toThrow('non è un colore esadecimale')
  })

  it('senza i18n il sito non ha lingue', () => {
    expect(panelLanguages(undefined)).toBeNull()
  })
})

describe('il connettore', () => {
  it('inietta le sue rotte accanto a quelle del pannello, e i metadati alla radice', () => {
    const { injectRoute } = setup({ pages: './p.ts' })
    const connector = injectRoute.mock.calls.slice(2).map(([injected]) => injected)
    expect(connector.map(({ pattern, entrypoint }) => [pattern, entrypoint])).toEqual([
      ['/pannello/mcp', '@elia97/pannello/connector-mcp.js'],
      ['/pannello/autorizza', '@elia97/pannello/authorize.astro'],
      ['/pannello/token', '@elia97/pannello/connector-token.js'],
      ['/.well-known/oauth-protected-resource', '@elia97/pannello/connector-metadata.js'],
      ['/.well-known/oauth-protected-resource/pannello/mcp', '@elia97/pannello/connector-metadata.js'],
      ['/.well-known/oauth-authorization-server', '@elia97/pannello/connector-metadata.js'],
      ['/.well-known/oauth-authorization-server/pannello/mcp', '@elia97/pannello/connector-metadata.js'],
    ])
    expect(connector.every(({ prerender }) => prerender === false)).toBe(true)
  })

  it('avvisa dove la barra in fondo agli indirizzi gli impedisce di collegarsi', () => {
    const hook = panel({ pages: './p.ts' }).hooks['astro:config:setup'] as (params: unknown) => void
    const logger = { warn: vi.fn() }
    const params = { injectRoute: vi.fn(), updateConfig: vi.fn(), logger }
    for (const trailingSlash of ['never', 'always']) {
      hook({ config: { root: new URL('file:///site/'), trailingSlash }, ...params })
    }
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('trailingSlash'))
  })
})

describe('il canvas', () => {
  it('con il layout del sito inietta la route del canvas, l’unica che importa i componenti', () => {
    const { injectRoute, updateConfig } = setup({ pages: './p.ts', collections: './c.ts', layout: './l.astro' })
    expect(injectRoute).toHaveBeenCalledWith({
      pattern: '/pannello/anteprima/[...lang]',
      entrypoint: '@elia97/pannello/canvas.astro',
      prerender: false,
    })
    const plugin = updateConfig.mock.calls[0]?.[0].vite.plugins[0]
    expect(plugin.load('\0virtual:pannello/sections')).toContain('export const hasCanvas = true')
    const canvas = plugin.resolveId('virtual:pannello/canvas')
    expect(plugin.load(canvas)).toBe(
      'export { pages } from "/site/p.ts"\nexport { collections } from "/site/c.ts"\nexport const languages = null\nexport { default as Layout } from "/site/l.astro"\n',
    )
    const stub = plugin.resolveId('@/hero.astro', '/site/p.ts?pannello-registry')
    expect(plugin.load(stub)).toBe('export default () => null\n')
    expect(plugin.resolveId('@/hero.astro', '/site/p.ts')).toBeUndefined()
  })
})

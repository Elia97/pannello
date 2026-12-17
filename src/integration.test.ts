import { describe, expect, it, vi } from 'vitest'

import panel, { sectionsModule } from './integration.ts'

function setup(options: Parameters<typeof panel>[0]) {
  const injectRoute = vi.fn()
  const updateConfig = vi.fn()
  const hook = panel(options).hooks['astro:config:setup'] as (params: unknown) => void
  hook({ config: { root: new URL('file:///site/') }, injectRoute, updateConfig })
  return { injectRoute, updateConfig }
}

describe('panel', () => {
  it('inietta la pagina a richiesta e porta le sezioni del sito nel modulo virtuale', async () => {
    const { injectRoute, updateConfig } = setup({ sections: './src/panel.ts' })
    expect(injectRoute).toHaveBeenCalledWith({
      pattern: '/pannello',
      entrypoint: '@elia97/pannello/page.astro',
      prerender: false,
    })
    const { vite } = updateConfig.mock.calls[0]?.[0] ?? {}
    expect(vite.ssr.noExternal).toEqual(['@elia97/pannello'])
    const plugin = vite.plugins[0]
    expect(plugin.resolveId('virtual:pannello/sections')).toBe('\0virtual:pannello/sections')
    expect(plugin.resolveId('other')).toBeUndefined()
    expect(plugin.load('\0virtual:pannello/sections')).toBe(
      'export { sections } from "/site/src/panel.ts"\nexport const route = "/pannello"\n',
    )
    expect(plugin.load('other')).toBeUndefined()
  })

  it('accetta un percorso assoluto e un indirizzo diverso', () => {
    const { injectRoute, updateConfig } = setup({ sections: '/abs/panel.ts', route: '/admin' })
    expect(injectRoute).toHaveBeenCalledWith(expect.objectContaining({ pattern: '/admin' }))
    expect(updateConfig.mock.calls[0]?.[0].vite.plugins[0].load('\0virtual:pannello/sections')).toContain(
      '"/abs/panel.ts"',
    )
    expect(sectionsModule('/x.ts', '/p').name).toBe('pannello:sections')
  })
})

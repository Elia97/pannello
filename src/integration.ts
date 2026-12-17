import { isAbsolute, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { AstroIntegration } from 'astro'

const VIRTUAL_ID = 'virtual:pannello/sections'
const RESOLVED_ID = `\0${VIRTUAL_ID}`

export interface PanelOptions {
  sections: string
  route?: string
}

export function sectionsModule(sectionsPath: string, route: string) {
  return {
    name: 'pannello:sections',
    resolveId(id: string) {
      return id === VIRTUAL_ID ? RESOLVED_ID : undefined
    },
    load(id: string) {
      if (id !== RESOLVED_ID) return undefined
      return `export { sections } from ${JSON.stringify(sectionsPath)}\nexport const route = ${JSON.stringify(route)}\n`
    },
  }
}

export default function panel({ sections, route = '/pannello' }: PanelOptions): AstroIntegration {
  return {
    name: '@elia97/pannello',
    hooks: {
      'astro:config:setup': ({ config, injectRoute, updateConfig }) => {
        const root = fileURLToPath(config.root)
        const sectionsPath = isAbsolute(sections) ? sections : resolve(root, sections)
        injectRoute({ pattern: route, entrypoint: '@elia97/pannello/page.astro', prerender: false })
        updateConfig({
          vite: {
            plugins: [sectionsModule(sectionsPath, route)],
            ssr: { noExternal: ['@elia97/pannello'] },
          },
        })
      },
    },
  }
}

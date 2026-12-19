import { isAbsolute, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { AstroConfig, AstroIntegration } from 'astro'

import { loginPath } from './access.ts'
import type { PanelLanguages } from './sections.ts'

const VIRTUAL_ID = 'virtual:pannello/sections'
const RESOLVED_ID = `\0${VIRTUAL_ID}`

export interface PanelOptions {
  pages: string
  route?: string
}

export function panelLanguages(i18n: AstroConfig['i18n']): PanelLanguages | null {
  if (!i18n) return null
  const all = i18n.locales.map((locale) => (typeof locale === 'string' ? locale : locale.path))
  return { default: i18n.defaultLocale, all }
}

export function sectionsModule(
  pagesPath: string,
  route: string,
  site?: string,
  languages: PanelLanguages | null = null,
) {
  return {
    name: 'pannello:sections',
    resolveId(id: string) {
      return id === VIRTUAL_ID ? RESOLVED_ID : undefined
    },
    load(id: string) {
      if (id !== RESOLVED_ID) return undefined
      return [
        `export { pages } from ${JSON.stringify(pagesPath)}`,
        `export const route = ${JSON.stringify(route)}`,
        `export const site = ${JSON.stringify(site ?? null)}`,
        `export const languages = ${JSON.stringify(languages)}`,
        '',
      ].join('\n')
    },
  }
}

export default function panel({ pages, route = '/pannello' }: PanelOptions): AstroIntegration {
  return {
    name: '@elia97/pannello',
    hooks: {
      'astro:config:setup': ({ config, injectRoute, updateConfig }) => {
        const root = fileURLToPath(config.root)
        const pagesPath = isAbsolute(pages) ? pages : resolve(root, pages)
        injectRoute({ pattern: route, entrypoint: '@elia97/pannello/page.astro', prerender: false })
        injectRoute({ pattern: loginPath(route), entrypoint: '@elia97/pannello/login.astro', prerender: false })
        updateConfig({
          vite: {
            plugins: [sectionsModule(pagesPath, route, config.site, panelLanguages(config.i18n))],
            ssr: { noExternal: ['@elia97/pannello'] },
          },
        })
      },
    },
  }
}

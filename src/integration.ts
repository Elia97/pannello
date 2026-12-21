import { isAbsolute, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { AstroConfig, AstroIntegration } from 'astro'

import { loginPath } from './access.ts'
import type { PanelLanguages } from './sections.ts'
import { type PanelTheme, panelTheme, type ThemeOptions } from './theme.ts'

const VIRTUAL_ID = 'virtual:pannello/sections'
const RESOLVED_ID = `\0${VIRTUAL_ID}`

export interface PanelOptions extends ThemeOptions {
  pages: string
  collections?: string
  route?: string
}

export function panelLanguages(i18n: AstroConfig['i18n']): PanelLanguages | null {
  if (!i18n) return null
  const all = i18n.locales.map((locale) => (typeof locale === 'string' ? locale : locale.path))
  return { default: i18n.defaultLocale, all }
}

interface ModuleOptions {
  pages: string
  collections?: string | undefined
  route: string
  site?: string | undefined
  languages?: PanelLanguages | null
  theme?: PanelTheme
}

export function sectionsModule({
  pages,
  collections,
  route,
  site,
  languages = null,
  theme = panelTheme({}),
}: ModuleOptions) {
  return {
    name: 'pannello:sections',
    resolveId(id: string) {
      return id === VIRTUAL_ID ? RESOLVED_ID : undefined
    },
    load(id: string) {
      if (id !== RESOLVED_ID) return undefined
      return [
        `export { pages } from ${JSON.stringify(pages)}`,
        collections === undefined
          ? 'export const collections = {}'
          : `export { collections } from ${JSON.stringify(collections)}`,
        `export const route = ${JSON.stringify(route)}`,
        `export const site = ${JSON.stringify(site ?? null)}`,
        `export const languages = ${JSON.stringify(languages)}`,
        `export const theme = ${JSON.stringify(theme)}`,
        '',
      ].join('\n')
    },
  }
}

export default function panel({
  pages,
  collections,
  route = '/pannello',
  accent,
  logo,
  name,
}: PanelOptions): AstroIntegration {
  return {
    name: '@elia97/pannello',
    hooks: {
      'astro:config:setup': ({ config, injectRoute, updateConfig }) => {
        const root = fileURLToPath(config.root)
        const fromRoot = (path: string) => (isAbsolute(path) ? path : resolve(root, path))
        const theme = panelTheme({ accent, logo, name }, config.site)
        injectRoute({ pattern: route, entrypoint: '@elia97/pannello/page.astro', prerender: false })
        injectRoute({ pattern: loginPath(route), entrypoint: '@elia97/pannello/login.astro', prerender: false })
        updateConfig({
          vite: {
            plugins: [
              sectionsModule({
                pages: fromRoot(pages),
                collections: collections === undefined ? undefined : fromRoot(collections),
                route,
                site: config.site,
                languages: panelLanguages(config.i18n),
                theme,
              }),
            ],
            ssr: { noExternal: ['@elia97/pannello'] },
          },
        })
      },
    },
  }
}

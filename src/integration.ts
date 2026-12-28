import { isAbsolute, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { AstroConfig, AstroIntegration } from 'astro'

import { loginPath } from './access.ts'
import { connectorPaths, RESOURCE_METADATA, SERVER_METADATA } from './connector-paths.ts'
import { messages } from './messages.ts'
import type { PanelLanguages } from './sections.ts'
import { type PanelTheme, panelTheme, type ThemeOptions } from './theme.ts'
import { canvasPath } from './view.ts'

const SECTIONS_ID = 'virtual:pannello/sections'
const CANVAS_ID = 'virtual:pannello/canvas'
const COMPONENT_ID = 'virtual:pannello/component'
const REGISTRY_QUERY = '?pannello-registry'

export interface PanelOptions extends ThemeOptions {
  pages: string
  collections?: string
  layout?: string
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
  layout?: string | undefined
  route: string
  site?: string | undefined
  languages?: PanelLanguages | null
  theme?: PanelTheme
}

export function sectionsModule({
  pages,
  collections,
  layout,
  route,
  site,
  languages = null,
  theme = panelTheme({}),
}: ModuleOptions) {
  const registries = (query: string) => [
    `export { pages } from ${JSON.stringify(`${pages}${query}`)}`,
    collections === undefined
      ? 'export const collections = {}'
      : `export { collections } from ${JSON.stringify(`${collections}${query}`)}`,
  ]
  return {
    name: 'pannello:sections',
    enforce: 'pre' as const,
    // Astro lega il CSS di un componente a ogni pagina che lo importa, anche con import(): il pannello legge
    // il registro senza i componenti, e quelli veri li importa soltanto la route del canvas.
    resolveId(id: string, importer?: string) {
      if (id === SECTIONS_ID || id === CANVAS_ID) return `\0${id}`
      return id.endsWith('.astro') && importer?.endsWith(REGISTRY_QUERY) ? `\0${COMPONENT_ID}` : undefined
    },
    load(id: string) {
      if (id === `\0${COMPONENT_ID}`) return 'export default () => null\n'
      if (id === `\0${CANVAS_ID}`) {
        return [
          ...registries(''),
          `export const languages = ${JSON.stringify(languages)}`,
          `export { default as Layout } from ${JSON.stringify(layout)}`,
          '',
        ].join('\n')
      }
      if (id !== `\0${SECTIONS_ID}`) return undefined
      return [
        ...registries(REGISTRY_QUERY),
        `export const route = ${JSON.stringify(route)}`,
        `export const site = ${JSON.stringify(site ?? null)}`,
        `export const languages = ${JSON.stringify(languages)}`,
        `export const theme = ${JSON.stringify(theme)}`,
        `export const hasCanvas = ${layout !== undefined}`,
        '',
      ].join('\n')
    },
  }
}

function connectorRoutes(route: string): [pattern: string, file: string][] {
  const { mcp, authorize, token } = connectorPaths(route)
  const documents = [RESOURCE_METADATA, SERVER_METADATA].flatMap((path) => [path, `${path}${mcp}`])
  return [
    [mcp, 'connector-mcp.js'],
    [authorize, 'authorize.astro'],
    [token, 'connector-token.js'],
    ...documents.map((path): [string, string] => [path, 'connector-metadata.js']),
  ]
}

export default function panel({
  pages,
  collections,
  layout,
  route = '/pannello',
  accent,
  logo,
  name,
}: PanelOptions): AstroIntegration {
  return {
    name: '@elia97/pannello',
    hooks: {
      'astro:config:setup': ({ config, injectRoute, updateConfig, logger }) => {
        const root = fileURLToPath(config.root)
        const fromRoot = (path: string) => (isAbsolute(path) ? path : resolve(root, path))
        const theme = panelTheme({ accent, logo, name }, config.site)
        injectRoute({ pattern: route, entrypoint: '@elia97/pannello/page.astro', prerender: false })
        injectRoute({ pattern: loginPath(route), entrypoint: '@elia97/pannello/login.astro', prerender: false })
        if (config.trailingSlash === 'always') logger.warn(messages.connectorTrailingSlash)
        for (const [pattern, file] of connectorRoutes(route)) {
          injectRoute({ pattern, entrypoint: `@elia97/pannello/${file}`, prerender: false })
        }
        if (layout !== undefined) {
          const pattern = `${canvasPath(route, null)}/[...lang]`
          injectRoute({ pattern, entrypoint: '@elia97/pannello/canvas.astro', prerender: false })
        }
        updateConfig({
          vite: {
            plugins: [
              sectionsModule({
                pages: fromRoot(pages),
                collections: collections === undefined ? undefined : fromRoot(collections),
                layout: layout === undefined ? undefined : fromRoot(layout),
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

import node from '@astrojs/node'
import panel from '@elia97/pannello'
import { defineConfig } from 'astro/config'

// Come in un sito la cui build unisce il ClientRouter a uno script caricato da ogni pagina, pannello compreso.
const routerOnEveryPage = {
  name: 'router-on-every-page',
  hooks: {
    'astro:config:setup': ({ injectScript }) =>
      injectScript('page', "import 'astro/components/ClientRouter.astro?astro&type=script&index=0&lang.ts'"),
  },
}

export default defineConfig({
  site: process.env.FIXTURE_SITE,
  adapter: node({ mode: 'standalone' }),
  i18n: { defaultLocale: 'it', locales: ['it', 'en'] },
  integrations: [
    panel({
      pages: './src/panel-pages.ts',
      collections: './src/panel-collections.ts',
      layout: './src/layouts/site.astro',
    }),
    routerOnEveryPage,
  ],
})

import node from '@astrojs/node'
import panel from '@elia97/pannello'
import { defineConfig } from 'astro/config'

export default defineConfig({
  adapter: node({ mode: 'standalone' }),
  i18n: { defaultLocale: 'it', locales: ['it', 'en'] },
  integrations: [
    panel({
      pages: './src/panel-pages.ts',
      collections: './src/panel-collections.ts',
      layout: './src/layouts/site.astro',
    }),
  ],
})

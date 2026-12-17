import node from '@astrojs/node'
import panel from '@elia97/pannello'
import { defineConfig } from 'astro/config'

export default defineConfig({
  adapter: node({ mode: 'standalone' }),
  integrations: [panel({ sections: './src/panel-sections.ts' })],
})

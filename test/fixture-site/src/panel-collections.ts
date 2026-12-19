import { definePanelCollections } from '@elia97/pannello'
import { z } from 'astro/zod'

export const collections = definePanelCollections({
  services: {
    title: 'Services',
    folder: 'src/content/services',
    format: 'yaml',
    schema: z.strictObject({
      title: z.string().min(1).meta({ label: 'Title' }),
      summary: z.string().meta({ label: 'Summary', widget: 'textarea' }).optional(),
    }),
  },
  posts: {
    title: 'Posts',
    folder: 'src/content/posts',
    format: 'markdown',
    schema: z.strictObject({
      title: z.string().min(1).meta({ label: 'Title' }),
      pubDate: z.coerce.date().meta({ label: 'Published on' }),
      draft: z.boolean().default(false).meta({ label: 'Draft' }),
    }),
  },
})

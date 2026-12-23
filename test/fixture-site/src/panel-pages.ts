import { definePanelPages, imageSchema } from '@elia97/pannello'
import { z } from 'astro/zod'

import Hero from './components/hero.astro'

export const pages = definePanelPages({
  homepage: {
    title: 'Homepage',
    sections: {
      hero: {
        title: 'Hero',
        file: 'src/content/homepage/hero.yml',
        component: Hero,
        schema: z.strictObject({
          section: z.literal('hero'),
          title: z.string().min(1).meta({ label: 'Title' }),
          photo: imageSchema().meta({ label: 'Photo' }).optional(),
          buttons: z
            .array(z.strictObject({ label: z.string().min(1).meta({ label: 'Button text' }), url: z.string().min(1) }))
            .max(2)
            .default([]),
        }),
      },
    },
  },
  contact: {
    title: 'Contact',
    sections: {
      intro: {
        title: 'Intro',
        file: 'src/content/contact/intro.yml',
        schema: z.strictObject({
          section: z.literal('intro'),
          headline: z
            .tuple([z.string().min(1).meta({ label: 'First line' }), z.string().min(1)])
            .meta({ label: 'Headline' }),
          body: z.string().min(1).meta({ label: 'Body', widget: 'textarea' }),
          hours: z.union([z.string(), z.array(z.string())]).meta({ label: 'Opening hours' }),
          featured: z.boolean().default(true).meta({ label: 'Featured' }),
          width: z.enum(['wide', 'narrow']).default('narrow').meta({ label: 'Width' }),
          links: z.array(z.strictObject({ label: z.string().min(1), newTab: z.boolean().default(true) })).default([]),
        }),
      },
    },
  },
})

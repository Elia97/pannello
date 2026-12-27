import { definePanelPages, imageSchema, pdfSchema, videoSchema } from '@elia97/pannello'
import { z } from 'astro/zod'

import Banner from './components/banner.astro'
import Hero from './components/hero.astro'

const translated = z.strictObject({ it: z.string().min(1), en: z.string().min(1) })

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
          brochure: pdfSchema().meta({ label: 'Brochure' }).optional(),
          tour: videoSchema().meta({ label: 'Tour' }).optional(),
          hours: z.union([z.string(), z.array(z.string())]).meta({ label: 'Opening hours' }),
          featured: z.boolean().default(true).meta({ label: 'Featured' }),
          width: z
            .enum(['wide', 'narrow'])
            .default('narrow')
            .meta({ label: 'Width', options: { wide: 'Full width' } }),
          links: z.array(z.strictObject({ label: z.string().min(1), newTab: z.boolean().default(true) })).default([]),
        }),
      },
      banner: {
        title: 'Banner',
        file: 'src/content/contact/banner.yml',
        singleFile: true,
        component: Banner,
        schema: z.strictObject({
          section: z.literal('banner'),
          title: translated.meta({ label: 'Title' }),
          url: z.string().min(1).meta({ label: 'Link' }),
          rooms: z.array(z.strictObject({ size: z.number(), name: translated.meta({ label: 'Name' }) })).default([]),
          notes: z.array(translated).meta({ label: 'Notes' }).default([]),
        }),
      },
    },
  },
})

import { definePanelSections } from '@elia97/pannello'
import { z } from 'astro/zod'

export const sections = definePanelSections({
  hero: {
    title: 'Homepage · Hero',
    file: 'src/content/hero.yml',
    schema: z.strictObject({
      section: z.literal('hero'),
      title: z.string().min(1).meta({ label: 'Title' }),
      buttons: z
        .array(z.strictObject({ label: z.string().min(1).meta({ label: 'Button text' }), url: z.string().min(1) }))
        .max(2)
        .default([]),
    }),
  },
})

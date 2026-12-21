import { z } from 'astro/zod'

import { definePanelCollections } from '../../src/collections.ts'
import { backgroundSchema, imageSchema } from '../../src/image.ts'
import { definePanelPages } from '../../src/sections.ts'
import { panelTheme } from '../../src/theme.ts'

function isAllowedCtaUrl(value: string): boolean {
  return /^(\/|#|https?:|mailto:|tel:)/.test(value)
}

const ctaSchema = z.strictObject({
  label: z.string().min(1).meta({ label: 'Button text' }),
  url: z.string().min(1).refine(isAllowedCtaUrl).meta({ label: 'Link', hint: 'A site path, an anchor or a full URL' }),
})

export const heroSchema = z.strictObject({
  section: z.literal('hero'),
  eyebrow: z.string().meta({ label: 'Eyebrow' }).optional(),
  title: z.string().min(1).max(80).meta({ label: 'Title' }),
  subtitle: z.string().meta({ label: 'Subtitle', widget: 'textarea' }).optional(),
  align: z.enum(['start', 'center']).meta({ label: 'Alignment' }).optional(),
  image: backgroundSchema().meta({ label: 'Background' }).optional(),
  buttons: z.array(ctaSchema).max(2).meta({ label: 'Buttons' }).default([]),
  tags: z.array(z.string().min(1)).optional(),
})

export const introSchema = z.strictObject({
  section: z.literal('intro'),
  body: z.string().min(1).meta({ label: 'Body', widget: 'textarea' }),
  photo: imageSchema().meta({ label: 'Photo' }).optional(),
})

export const pages = definePanelPages({
  homepage: {
    title: 'Homepage',
    sections: {
      hero: { title: 'Hero', file: 'test/fixtures/hero.yml', schema: heroSchema },
    },
  },
  contact: {
    title: 'Contact',
    sections: {
      intro: { title: 'Intro', file: 'test/fixtures/contact/intro.yml', schema: introSchema },
    },
  },
})

export const serviceSchema = z.strictObject({
  title: z.string().min(1).meta({ label: 'Title' }),
  summary: z.string().meta({ label: 'Summary', widget: 'textarea' }).optional(),
})

export const postSchema = z.strictObject({
  title: z.string().min(1).meta({ label: 'Title' }),
  pubDate: z.coerce.date().meta({ label: 'Published on' }),
  draft: z.boolean().default(false).meta({ label: 'Draft' }),
})

export const collections = definePanelCollections({
  services: { title: 'Services', folder: 'content/services', format: 'yaml', schema: serviceSchema },
  posts: { title: 'Posts', folder: 'content/posts', format: 'markdown', schema: postSchema },
})

export const languages = { default: 'it', all: ['it', 'en'] }

export const route = '/pannello'
export const site = null
export const theme = panelTheme({ accent: '#9a3412', name: 'Example Site' })

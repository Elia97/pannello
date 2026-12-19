import { z } from 'astro/zod'

import { backgroundSchema, imageSchema } from '../../src/image.ts'
import { definePanelPages } from '../../src/sections.ts'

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
  tags: z.array(z.string()).optional(),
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

export const languages = { default: 'it', all: ['it', 'en'] }

export const route = '/pannello'
export const site = null

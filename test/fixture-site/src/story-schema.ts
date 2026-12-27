import { imageSchema, videoSchema } from '@elia97/pannello'
import { z } from 'astro/zod'

const media = z.discriminatedUnion('kind', [
  imageSchema()
    .extend({ kind: z.literal('photo') })
    .meta({ label: 'Photo' }),
  z
    .strictObject({
      kind: z.literal('video'),
      src: videoSchema(),
      title: z.string().min(1).meta({ label: 'Title' }),
    })
    .meta({ label: 'Video', hint: 'Upright videos only' }),
])

const hero = z
  .strictObject({
    type: z.literal('hero'),
    heading: z.string().min(1).meta({ label: 'Heading' }),
    intro: z.string().meta({ label: 'Intro' }).optional(),
    wide: z.boolean().default(true).meta({ label: 'Full width' }),
  })
  .meta({ label: 'Opening' })

const text = z.strictObject({
  type: z.literal('text'),
  body: z.string().min(1).meta({ label: 'Body', widget: 'textarea' }),
  stats: z
    .array(z.strictObject({ value: z.string().min(1).meta({ label: 'Value' }) }))
    .meta({ label: 'Stats' })
    .optional(),
})

const gallery = z
  .strictObject({ type: z.literal('gallery'), items: z.array(media).min(1).max(3).meta({ label: 'Items' }) })
  .meta({ label: 'Gallery' })

const picture = z
  .strictObject({
    type: z.literal('picture'),
    media: media.meta({ label: 'Media' }),
  })
  .meta({ label: 'Picture' })

export const storySchema = z.strictObject({
  title: z.string().min(1).meta({ label: 'Title' }),
  cover: media.meta({ label: 'Cover' }).optional(),
  blocks: z
    .array(z.discriminatedUnion('type', [hero, text, gallery, picture]))
    .refine((blocks) => blocks.filter(({ type }) => type === 'hero').length === 1, 'Exactly one opening.')
    .meta({ label: 'Blocks' }),
})

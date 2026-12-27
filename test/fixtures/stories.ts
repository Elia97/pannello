import { z } from 'astro/zod'

import { imageSchema } from '../../src/image.ts'
import { videoSchema } from '../../src/video.ts'
import { reference } from './references.ts'

const photo = imageSchema()
  .extend({ kind: z.literal('photo') })
  .meta({ label: 'Photo' })

const video = z
  .strictObject({ kind: z.literal('video'), src: videoSchema(), title: z.string().min(1), alt: z.string().optional() })
  .meta({ label: 'Video', hint: 'Upright videos only' })

export const mediaSchema = z.discriminatedUnion('kind', [photo, video])

const hero = z
  .strictObject({
    type: z.literal('hero'),
    heading: z.string().min(1),
    wide: z.boolean().default(true),
    cover: mediaSchema.optional(),
  })
  .meta({ label: 'Hero' })

const text = z.strictObject({
  type: z.literal('text'),
  eyebrow: z.string().optional(),
  items: z.array(z.string().min(1)).default([]),
  body: z.string().min(1).meta({ widget: 'textarea' }),
  category: reference('categories').optional(),
})

const gallery = z
  .strictObject({ type: z.literal('gallery'), items: z.array(mediaSchema).max(3) })
  .refine(({ items }) => items.length !== 2, 'One item or three.')
  .meta({ label: 'Gallery' })

export const storySchema = z.strictObject({
  title: z.string().min(1),
  cover: mediaSchema.meta({ label: 'Cover' }).optional(),
  blocks: z
    .array(z.discriminatedUnion('type', [hero, text, gallery]))
    .refine((blocks) => blocks.filter(({ type }) => type === 'hero').length === 1, 'Exactly one hero.')
    .meta({ label: 'Blocks' }),
})

export const VIDEO = 'https://res.cloudinary.com/demo/video/upload/dog.mp4'

export const STORY = `title: Launch
cover:
  kind: photo # kept
  src: /launch.jpg
  alt: 'The launch'
blocks:
  - type: hero
    heading: "Launch day" # kept
  - type: text
    eyebrow: ''
    items: [ One, Two ]
    body: >-
      A folded text that goes on for a while, so that it takes more than one line
      in the file.
  - type: gallery
    items:
      - kind: photo
        src: /one.jpg
        alt: One
      - src: ${VIDEO}
        kind: video
        title: A dog
      - { kind: photo, src: /two.jpg, alt: Two }
`

import { z } from 'astro/zod'

import { isPanelImageSrc } from './image-src.ts'
import { messages } from './messages.ts'

function srcSchema() {
  return z
    .string()
    .min(1)
    .refine(isPanelImageSrc, { message: messages.imageSrc })
    .meta({ label: messages.imageLabel, widget: 'image' })
}

export function imageSchema() {
  return z.strictObject({
    src: srcSchema(),
    alt: z.string().trim().min(1).meta({ label: messages.altLabel, hint: messages.altHint }),
  })
}

export function backgroundSchema() {
  return z.strictObject({ src: srcSchema() })
}

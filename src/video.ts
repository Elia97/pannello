import { z } from 'astro/zod'

import { messages } from './messages.ts'
import { isPanelVideoSrc } from './video-src.ts'

export function videoSchema() {
  return z
    .string()
    .min(1)
    .refine(isPanelVideoSrc, { message: messages.videoSrc })
    .meta({ label: messages.videoLabel, widget: 'video' })
}

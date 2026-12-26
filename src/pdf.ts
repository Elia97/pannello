import { z } from 'astro/zod'

import { messages } from './messages.ts'
import { isPanelPdfSrc } from './pdf-src.ts'

export function pdfSchema() {
  return z
    .string()
    .min(1)
    .refine(isPanelPdfSrc, { message: messages.pdfSrc })
    .meta({ label: messages.pdfLabel, widget: 'pdf' })
}

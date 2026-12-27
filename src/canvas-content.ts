import type { z } from 'astro/zod'
import { marked } from 'marked'

import { findEntry, type PanelCollections } from './collections.ts'
import { errorsByControl } from './control-errors.ts'
import { BODY_END, BODY_START, markFields } from './field-marks.ts'
import { describeObject } from './fields.ts'
import { formDataToValues } from './form-values.ts'
import { submittedBody } from './save.ts'
import { findTarget, type PanelComponent, type PanelLanguages, type PanelPages } from './sections.ts'
import { type FieldErrors, validateContent } from './validation.ts'

export interface CanvasContent {
  component: PanelComponent
  props: Record<string, unknown>
  html?: string
}

function markedContent(schema: z.ZodObject, data: FormData) {
  const fields = describeObject(schema)
  const values = formDataToValues(fields, data)
  const validation = validateContent(schema, values)
  return validation.success
    ? { values: markFields(fields, validation.data) }
    : { errors: errorsByControl(fields, values, validation.errors) }
}

function bodyHtml(body: string): string {
  return `<!--${BODY_START}-->${marked.parse(body, { async: false })}<!--${BODY_END}-->`
}

export function canvasContent(
  pages: PanelPages,
  collections: PanelCollections,
  languages: PanelLanguages | null,
  data: FormData,
): CanvasContent | { errors: FieldErrors } | undefined {
  const request = Object.fromEntries(data)
  const section = findTarget(pages, languages, request)?.entry
  if (section?.component) {
    const { values, errors } = markedContent(section.schema, data)
    return values ? { component: section.component, props: values } : { errors }
  }
  const target = findEntry(collections, languages, request)
  if (!target?.definition.component) return undefined
  const { component, schema, format } = target.definition
  const { values, errors } = markedContent(schema, data)
  if (!values) return { errors }
  const props = { entry: { id: target.entry, collection: target.collection, data: values } }
  return format === 'markdown' ? { component, props, html: bodyHtml(submittedBody(data)) } : { component, props }
}

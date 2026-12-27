import { isEntryId, type PanelCollection } from './collections.ts'
import { errorsByControl } from './control-errors.ts'
import { describeObject, type Field } from './fields.ts'
import { formDataToValues } from './form-values.ts'
import { messages } from './messages.ts'
import { submittedBody } from './save.ts'
import { findTarget, type PanelLanguages, type PanelPages, type PanelTarget } from './sections.ts'
import { type FieldErrors, validateContent } from './validation.ts'

export interface Editor {
  action: string
  busy: 'save' | 'create'
  submit: string
  note: string
  hidden: Record<string, string | undefined>
  fields: Field[]
  values: Record<string, unknown>
  errors: FieldErrors
  body?: string | undefined
  entryId?: string | undefined
}

export interface SubmittedForm {
  target: PanelTarget
  values: Record<string, unknown>
  sha: string
  errors: FieldErrors
}

export function submittedForm(
  pages: PanelPages,
  languages: PanelLanguages | null,
  data: FormData,
): SubmittedForm | undefined {
  const target = findTarget(pages, languages, {
    page: data.get('page'),
    section: data.get('section'),
    lang: data.get('lang'),
  })
  const sha = data.get('sha')
  if (!target || typeof sha !== 'string') return undefined
  const fields = describeObject(target.entry.schema)
  const values = formDataToValues(fields, data)
  const validation = validateContent(target.entry.schema, values)
  return { target, values, sha, errors: validation.success ? {} : errorsByControl(fields, values, validation.errors) }
}

export interface SubmittedEntry {
  values: Record<string, unknown>
  body: string
  sha: string | undefined
  entry: string
  errors: FieldErrors
}

export function submittedEntry(
  definition: PanelCollection,
  languages: PanelLanguages | null,
  data: FormData,
): SubmittedEntry {
  const fields = describeObject(definition.schema)
  const values = formDataToValues(fields, data)
  const validation = validateContent(definition.schema, values)
  const errors = validation.success ? {} : errorsByControl(fields, values, validation.errors)
  const entry = data.get('entry')
  const sha = data.get('sha')
  if (!isEntryId(entry, languages)) errors.entry = messages.entryIdInvalid
  return {
    values,
    body: submittedBody(data),
    sha: typeof sha === 'string' ? sha : undefined,
    entry: typeof entry === 'string' ? entry : '',
    errors,
  }
}

const languageNames = new Intl.DisplayNames(['it'], { type: 'language' })

export function languageName(code: string): string {
  try {
    const name = languageNames.of(code) ?? code
    return name.charAt(0).toUpperCase() + name.slice(1)
  } catch {
    return code
  }
}

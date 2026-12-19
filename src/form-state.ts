import { describeObject, formDataToValues } from './fields.ts'
import { findTarget, type PanelLanguages, type PanelPages, type PanelTarget } from './sections.ts'
import { type FieldErrors, validateContent } from './validation.ts'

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
  const values = formDataToValues(describeObject(target.entry.schema), data)
  const validation = validateContent(target.entry.schema, values)
  return { target, values, sha, errors: validation.success ? {} : validation.errors }
}

const languageNames = new Intl.DisplayNames(['it'], { type: 'language' })

export function languageName(code: string): string {
  try {
    return languageNames.of(code) ?? code
  } catch {
    return code
  }
}

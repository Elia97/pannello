import { z } from 'astro/zod'

import { messages } from './messages.ts'

export type FieldErrors = Record<string, string>

type Issue = Parameters<z.core.$ZodErrorMap>[0]

const italian = z.locales.it().localeError

function sizeMessage(issue: Issue, limit: 'minimum' | 'maximum'): string | undefined {
  const bound = Number((issue as { [key: string]: unknown })[limit])
  const origin = (issue as { origin?: string }).origin
  if (origin === 'string') {
    if (limit === 'minimum') return bound <= 1 ? messages.required : messages.minLength(bound)
    return messages.maxLength(bound)
  }
  if (origin === 'array') return limit === 'minimum' ? messages.minItems(bound) : messages.maxItems(bound)
  return undefined
}

function issueMessage(issue: Issue): string | undefined {
  switch (issue.code) {
    case 'invalid_type':
      return issue.input === undefined ? messages.required : undefined
    case 'too_small':
      return sizeMessage(issue, 'minimum')
    case 'too_big':
      return sizeMessage(issue, 'maximum')
    case 'invalid_value':
      return messages.choose
    case 'custom':
      return messages.invalidValue
    default:
      return undefined
  }
}

const italianErrors: z.core.$ZodErrorMap = (issue) => issueMessage(issue) ?? italian(issue)

export function fieldName(path: readonly PropertyKey[], prefix = 'content'): string {
  return [prefix, ...path.map(String)].join('.')
}

export type Validation<T> = { success: true; data: T } | { success: false; errors: FieldErrors }

export function validateContent<T>(schema: z.ZodType<T>, values: unknown): Validation<T> {
  const parsed = schema.safeParse(values, { error: italianErrors })
  if (parsed.success) return { success: true, data: parsed.data }
  const errors: FieldErrors = {}
  for (const issue of parsed.error.issues) errors[fieldName(issue.path)] ??= issue.message
  return { success: false, errors }
}

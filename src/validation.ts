import { z } from 'astro/zod'

import { messages } from './messages.ts'

export type FieldErrors = Record<string, string>

type Issue = Parameters<z.core.$ZodErrorMap>[0]

const italian = z.locales.it().localeError

function numberMessage(bound: number, limit: 'minimum' | 'maximum', inclusive: boolean): string {
  if (limit === 'minimum') return inclusive ? messages.minValue(bound) : messages.above(bound)
  return inclusive ? messages.maxValue(bound) : messages.below(bound)
}

function sizeMessage(issue: Issue, limit: 'minimum' | 'maximum'): string | undefined {
  const bound = Number((issue as { [key: string]: unknown })[limit])
  const { origin, inclusive = true } = issue as { origin?: string; inclusive?: boolean }
  if (origin === 'number') return numberMessage(bound, limit, inclusive)
  if (origin === 'string') {
    if (limit === 'minimum') return bound <= 1 ? messages.required : messages.minLength(bound)
    return messages.maxLength(bound)
  }
  if (origin === 'array') return limit === 'minimum' ? messages.minItems(bound) : messages.maxItems(bound)
  return undefined
}

const FORMATS: Partial<Record<string, string>> = { url: messages.invalidUrl, email: messages.invalidEmail }

function typeMessage(issue: Issue & { code: 'invalid_type' }): string | undefined {
  if (issue.input === undefined) return messages.required
  if (issue.expected === 'int') return messages.notInteger
  if (issue.expected === 'date') return messages.notDate
  return issue.expected === 'number' ? messages.notNumber : undefined
}

function unionMessage(issue: Issue & { code: 'invalid_union' }): string | undefined {
  if (issue.discriminator !== undefined) return messages.unknownType
  return issue.input === undefined ? messages.required : undefined
}

function issueMessage(issue: Issue): string | undefined {
  switch (issue.code) {
    case 'invalid_type':
      return typeMessage(issue)
    case 'invalid_union':
      return unionMessage(issue)
    case 'invalid_format':
      return FORMATS[issue.format]
    case 'too_small':
      return sizeMessage(issue, 'minimum')
    case 'too_big':
      return sizeMessage(issue, 'maximum')
    case 'invalid_value':
      return messages.choose
    case 'unrecognized_keys':
      return messages.unknownField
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
  for (const issue of parsed.error.issues) {
    const paths = issue.code === 'unrecognized_keys' ? issue.keys.map((key) => [...issue.path, key]) : [issue.path]
    for (const path of paths) errors[fieldName(path)] ??= issue.message
  }
  return { success: false, errors }
}

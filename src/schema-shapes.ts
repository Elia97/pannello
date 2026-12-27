import { z } from 'astro/zod'

export function arrayLimits(schema: z.ZodArray): { min?: number; max?: number } {
  const limits: { min?: number; max?: number } = {}
  for (const check of schema._zod.def.checks ?? []) {
    const def = check._zod.def as { check: string; minimum?: number; maximum?: number }
    if (def.check === 'min_length' && def.minimum !== undefined) limits.min ??= def.minimum
    if (def.check === 'max_length' && def.maximum !== undefined) limits.max ??= def.maximum
  }
  return limits
}

const PROBE = 'probe'

// reference() di astro:content non dichiara la raccolta nello schema: la dà soltanto il valore che valida
// (createReference in astro/dist/content/runtime.js).
export function referencedCollection(schema: z.ZodType): string | undefined {
  if (!(schema instanceof z.ZodPipe) || !(schema.in instanceof z.ZodUnion)) return undefined
  const lookups = schema.in.options as z.ZodType[]
  if (!lookups.some((option) => option instanceof z.ZodObject && 'collection' in option.shape)) return undefined
  const { data } = schema.safeParse(PROBE) as { data?: { id?: unknown; collection?: unknown } }
  return data?.id === PROBE && typeof data.collection === 'string' ? data.collection : undefined
}

export function isTextOrList(schema: z.ZodType): boolean {
  if (!(schema instanceof z.ZodUnion) || schema.options.length !== 2) return false
  const options = schema.options as z.ZodType[]
  const list = options.find((option) => option instanceof z.ZodArray)
  return list?.element instanceof z.ZodString && options.some((option) => option instanceof z.ZodString)
}

export interface Choices {
  options: readonly string[]
  names?: ReadonlyMap<string, string>
}

export function enumChoices(schema: z.ZodEnum, names: Record<string, string> | undefined, path: string): Choices {
  const options = schema.options.map(String)
  if (names === undefined) return { options }
  const unknown = Object.keys(names).find((name) => !options.includes(name))
  if (unknown !== undefined) throw new Error(`panel: unknown option "${unknown}" named at "${path}"`)
  return { options, names: new Map(Object.entries(names)) }
}

function literalText(schema: unknown): string | undefined {
  const [value, ...others] = schema instanceof z.ZodLiteral ? schema.values : []
  return typeof value === 'string' && others.length === 0 ? value : undefined
}

export function unionOptions(schema: z.ZodDiscriminatedUnion, path = ''): Map<string, z.ZodObject> {
  const { discriminator } = schema._zod.def
  return new Map(
    schema.options.map((option, index) => {
      const type = option instanceof z.ZodObject ? literalText(option.shape[discriminator]) : undefined
      if (type === undefined)
        throw new Error(`panel: option ${index + 1} at "${path}" is not an object with one text as "${discriminator}"`)
      return [type, option as z.ZodObject]
    }),
  )
}

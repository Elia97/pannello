import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { reference } from '../test/fixtures/references.ts'
import { describeObject } from './fields.ts'
import { messages } from './messages.ts'
import { unknownFieldErrors } from './unknown-fields.ts'

const link = z.object({ label: z.string() })
const schema = z.object({
  title: z.string(),
  link: link.optional(),
  links: z.array(link).default([]),
  tags: z.array(z.string()).default([]),
  pairs: z.array(z.tuple([link, z.string()])).default([]),
  pair: z.tuple([link, z.string()]).optional(),
  block: z
    .discriminatedUnion('type', [
      z.object({ type: z.literal('quote'), by: link }),
      z.object({ type: z.literal('rule') }),
    ])
    .optional(),
  blocks: z.array(z.discriminatedUnion('type', [z.object({ type: z.literal('quote'), by: link })])).default([]),
  category: reference('categories').optional(),
  related: z.array(reference('products')).default([]),
})

const names = (values: unknown) => Object.keys(unknownFieldErrors(describeObject(schema), values as never))

describe('unknownFieldErrors', () => {
  it('un contenuto con le sole chiavi dello schema non ha errori', () => {
    const values = {
      title: 'T',
      link: { label: 'L' },
      links: [{ label: 'L' }],
      tags: ['a'],
      pairs: [[{ label: 'L' }, 'x']],
      pair: [{ label: 'L' }, 'x'],
      block: { type: 'quote', by: { label: 'L' } },
      blocks: [{ type: 'quote', by: { label: 'L' } }],
      category: { id: 'rifles', collection: 'categories' },
      related: ['urban', { id: 'city', collection: 'products' }],
    }
    expect(names(values)).toEqual([])
  })

  it('trova una chiave sconosciuta a ogni profondità, e la mette sul suo campo', () => {
    const extra = { label: 'L', x: 1 }
    const values = {
      x: 1,
      link: extra,
      links: [{ label: 'L' }, extra],
      pairs: [[extra, 'x']],
      pair: [extra, 'x', extra],
      block: { type: 'rule', by: 'x' },
      blocks: [{ type: 'quote', by: extra }],
      category: { slug: 'rifles', collection: 'categories' },
      related: ['urban', { id: 'city', collection: 'products', x: 1 }],
    }
    expect(names(values)).toEqual([
      'content.x',
      'content.link.x',
      'content.links.1.x',
      'content.pairs.0.0.x',
      'content.pair.0.x',
      'content.block.by',
      'content.blocks.0.by.x',
      'content.category.slug',
      'content.related.1.x',
    ])
    expect(unknownFieldErrors(describeObject(schema), { x: 1 })).toEqual({ 'content.x': messages.unknownField })
  })

  it('trova anche __proto__ e i nomi che ogni oggetto eredita', () => {
    const values = JSON.parse('{"__proto__": {"a": 1}, "link": {"label": "L", "__proto__": 1}, "constructor": 1}')
    expect(names(values)).toEqual(['content.__proto__', 'content.link.__proto__', 'content.constructor'])
  })

  it('di un tipo che non c’è, o di un valore della forma sbagliata, dice lo schema', () => {
    expect(names({ block: { type: 'nope', x: 1 }, blocks: [{ x: 1 }], link: 'x', links: 'x', related: 1 })).toEqual([])
  })
})

import { createReference } from 'astro/content/runtime'
import { z } from 'astro/zod'

import { definePanelCollections } from '../../src/collections.ts'
import { memoryFiles } from '../memory-store.ts'
import { languages } from './sections.ts'

export const reference = createReference()

export const productSchema = z.strictObject({
  title: z.string().min(1),
  category: reference('categories').meta({ label: 'Category' }),
  accessories: z.array(reference('accessories')).max(3).default([]),
  related: z.array(reference('products')).min(1).optional(),
  spare: reference('accessories').optional(),
})
export const plain = z.strictObject({ title: z.string().optional() })

export const collections = definePanelCollections({
  products: { title: 'Products', folder: 'c/products', format: 'yaml', schema: productSchema },
  categories: { title: 'Categories', folder: 'c/categories', format: 'yaml', schema: plain },
  accessories: { title: 'Accessories', folder: 'c/accessories', format: 'yaml', schema: plain },
})

export const URBAN = 'title: Urban\ncategory: rifles # kept\naccessories:\n  - gone\n  - scope\n  - bipod\n'
export const URBAN_EN = 'title: Urban\ncategory: en/rifles\naccessories:\n  - en/scope\n'

export function site() {
  const memory = memoryFiles({
    'c/products/urban.yml': URBAN,
    'c/products/en/urban.yml': URBAN_EN,
    'c/categories/rifles.yml': 'title: Fucili\n',
    'c/categories/en/rifles.yml': 'title: Rifles\n',
    'c/categories/italian-only.yml': 'title: Solo qui\n',
    'c/accessories/bipod.yml': 'title: Bipiede\n',
    'c/accessories/scope.yml': 'title: Ottica\n',
    'c/accessories/case.yml': '{}\n',
    'c/accessories/en/bipod.yml': 'title: Bipod\n',
    'c/accessories/en/scope.yml': 'title: Scope\n',
  })
  return { ...memory, source: { store: memory.store, collections, languages } }
}

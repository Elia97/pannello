import { vi } from 'vitest'

import type { CookieJar } from '../src/access.ts'

export function cookieJar(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return {
    get: (name: string) => (values.has(name) ? { value: values.get(name) as string } : undefined),
    set: vi.fn((name: string, value: string) => void values.set(name, value)),
    delete: vi.fn((name: string) => void values.delete(name)),
  } satisfies CookieJar
}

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

interface StoredCookie {
  value: string
  path: string
}

function pathMatches(cookiePath: string, requestPath: string): boolean {
  if (requestPath === cookiePath) return true
  if (!requestPath.startsWith(cookiePath)) return false
  return cookiePath.endsWith('/') || requestPath[cookiePath.length] === '/'
}

function defaultPath(requestPath: string): string {
  return requestPath.slice(0, requestPath.lastIndexOf('/')) || '/'
}

export function browserCookies() {
  const stored = new Map<string, StoredCookie>()
  const key = (name: string, path: string) => `${path} ${name}`
  return {
    at(requestPath: string): CookieJar {
      return {
        get(name) {
          const sent = [...stored.entries()].find(
            ([id, cookie]) => id.endsWith(` ${name}`) && pathMatches(cookie.path, requestPath),
          )
          return sent ? { value: sent[1].value } : undefined
        },
        set(name, value, options) {
          const path = typeof options.path === 'string' ? options.path : defaultPath(requestPath)
          stored.set(key(name, path), { value, path })
        },
        delete(name, options) {
          const path = typeof options.path === 'string' ? options.path : defaultPath(requestPath)
          stored.delete(key(name, path))
        },
      }
    },
  }
}

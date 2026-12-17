import { describe, expect, it } from 'vitest'

import { isDirectLocalRequest } from './loopback.ts'

describe('isDirectLocalRequest', () => {
  it('ammette solo un host di loopback senza X-Forwarded-For', () => {
    expect(isDirectLocalRequest(new Headers({ host: 'localhost:4321' }))).toBe(true)
    expect(isDirectLocalRequest(new Headers({ host: '127.0.0.1:4321' }))).toBe(true)
    expect(isDirectLocalRequest(new Headers({ host: '[::1]:4321' }))).toBe(true)
    expect(isDirectLocalRequest(new Headers({ host: 'localhost:4321', 'x-forwarded-for': '1.2.3.4' }))).toBe(false)
    expect(isDirectLocalRequest(new Headers({ host: 'site.example' }))).toBe(false)
    expect(isDirectLocalRequest(new Headers({ host: 'bad host' }))).toBe(false)
    expect(isDirectLocalRequest(new Headers())).toBe(false)
  })
})

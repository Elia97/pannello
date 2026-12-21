import { describe, expect, it } from 'vitest'

import { clientRequest } from '../test/client-request.ts'
import { isDirectLocalRequest } from './loopback.ts'

const LOCAL = { host: 'localhost:4321' }

describe('isDirectLocalRequest', () => {
  it.each(['127.0.0.1', '::1', '::ffff:127.0.0.1'])('ammette il client %s con un host di loopback', (address) => {
    expect(isDirectLocalRequest(clientRequest(address, LOCAL))).toBe(true)
    expect(isDirectLocalRequest(clientRequest(address, { host: '127.0.0.1:4321' }))).toBe(true)
    expect(isDirectLocalRequest(clientRequest(address, { host: '[::1]:4321' }))).toBe(true)
  })

  it.each(['192.168.1.20', '::ffff:192.168.1.20', 'fe80::1', ''])(
    'dalla rete, dal client «%s», non crede all’Host che dice localhost',
    (address) => {
      expect(isDirectLocalRequest(clientRequest(address, LOCAL))).toBe(false)
    },
  )

  it('non ammette un tunnel, che arriva da 127.0.0.1 con X-Forwarded-For o con un host esterno', () => {
    expect(isDirectLocalRequest(clientRequest('127.0.0.1', { ...LOCAL, 'x-forwarded-for': '1.2.3.4' }))).toBe(false)
    expect(isDirectLocalRequest(clientRequest('127.0.0.1', { host: 'site.example' }))).toBe(false)
    expect(isDirectLocalRequest(clientRequest('127.0.0.1', { host: 'bad host' }))).toBe(false)
    expect(isDirectLocalRequest(clientRequest('127.0.0.1'))).toBe(false)
  })
})

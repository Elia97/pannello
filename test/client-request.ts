import type { ClientRequest } from '../src/loopback.ts'

export function clientRequest(clientAddress: string, headers: Record<string, string> = {}): ClientRequest {
  return { request: new Request('http://site.example/', { headers }), clientAddress }
}

const LOOPBACK_ADDRESSES = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
export const LOOPBACK_HOSTNAMES: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]'])

export interface ClientRequest {
  readonly request: Request
  readonly clientAddress: string
}

function hasLoopbackHost(headers: Headers): boolean {
  const host = `http://${headers.get('host') ?? ''}`
  return URL.canParse(host) && LOOPBACK_HOSTNAMES.has(new URL(host).hostname)
}

// Un tunnel arriva da 127.0.0.1: ngrok aggiunge X-Forwarded-For a ogni richiesta che inoltra
// (ngrok.com/docs/universal-gateway/http), `ssh -R` no, e lì resta solo l'Host esterno.
export function isDirectLocalRequest(client: ClientRequest): boolean {
  const { headers } = client.request
  return LOOPBACK_ADDRESSES.has(client.clientAddress) && hasLoopbackHost(headers) && !headers.has('x-forwarded-for')
}

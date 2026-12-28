import { LOOPBACK_HOSTNAMES } from './loopback.ts'

export const CLAUDE_ORIGIN = 'https://claude.ai'
const CLIENT_PREFIX = `${CLAUDE_ORIGIN}/oauth/`
const REQUEST_TIMEOUT_MS = 5_000
const MAX_DOCUMENT_BYTES = 16_384

export interface ConnectorClient {
  id: string
  redirects: string[]
}

function isClientId(id: string): boolean {
  return id.startsWith(CLIENT_PREFIX) && !/[?#]/.test(id) && URL.canParse(id) && new URL(id).href === id
}

async function readLimited(response: Response): Promise<string> {
  const decoder = new TextDecoder()
  let text = ''
  let size = 0
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength
    if (size > MAX_DOCUMENT_BYTES) throw new Error(`more than ${MAX_DOCUMENT_BYTES} bytes`)
    text += decoder.decode(chunk, { stream: true })
  }
  return text
}

export function isLoopbackUrl(value: string): boolean {
  if (!URL.canParse(value)) return false
  const { protocol, hostname } = new URL(value)
  return protocol === 'http:' && LOOPBACK_HOSTNAMES.has(hostname)
}

function isReturnUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !URL.canParse(value)) return false
  return new URL(value).protocol === 'https:' || isLoopbackUrl(value)
}

function parseClient(id: string, text: string): ConnectorClient {
  const document: unknown = JSON.parse(text)
  const { client_id, redirect_uris } = (document ?? {}) as Record<string, unknown>
  if (client_id !== id || !Array.isArray(redirect_uris)) throw new Error('not the document of this client')
  return { id, redirects: redirect_uris.filter(isReturnUrl) }
}

export async function readClient(id: string | null): Promise<ConnectorClient | undefined> {
  if (id === null || !isClientId(id)) return undefined
  try {
    const response = await fetch(id, {
      headers: { accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!response.ok) throw new Error(`status ${response.status}`)
    return parseClient(id, await readLimited(response))
  } catch (error) {
    console.error(`[panel:connector] client document ${id} not read:`, error)
    return undefined
  }
}

function withoutPort(value: string): string {
  const url = new URL(value)
  url.port = ''
  return url.href
}

// Claude Code ascolta su una porta diversa a ogni accesso, e il suo documento la omette (RFC 8252 § 7.3).
export function acceptsReturn(client: ConnectorClient, value: string | null): value is string {
  if (value === null) return false
  if (client.redirects.includes(value)) return true
  return (
    isLoopbackUrl(value) &&
    client.redirects.some((known) => isLoopbackUrl(known) && withoutPort(known) === withoutPort(value))
  )
}

import { network, origin } from './built-site.ts'

export const MODERN = '2026-07-28'
export const LEGACY = '2025-11-25'
export const resource = `${origin}/pannello/mcp`

export function check(passed: boolean, name: string, seen?: unknown): void {
  if (!passed) throw new Error(`${name}${seen === undefined ? '' : `: ${JSON.stringify(seen)}`}`)
}

const _meta = {
  'io.modelcontextprotocol/protocolVersion': MODERN,
  'io.modelcontextprotocol/clientInfo': { name: 'pack-test', version: '1.0.0' },
  'io.modelcontextprotocol/clientCapabilities': {},
}

function modernHeaders(method: string, { name }: Record<string, unknown>): Record<string, string> {
  return { 'mcp-method': method, ...(typeof name === 'string' && { 'mcp-name': name }) }
}

export function call(
  method: string,
  params: Record<string, unknown>,
  protocol: string,
  headers: Record<string, string>,
) {
  const modern = protocol === MODERN
  return network(resource, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': protocol,
      ...(modern && modernHeaders(method, params)),
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: modern ? { ...params, _meta } : params }),
  })
}

export async function resultOf(response: Response) {
  const text = await response.text()
  const json = response.headers.get('content-type')?.includes('text/event-stream')
    ? text
        .split('\n')
        .find((line) => line.startsWith('data: {'))
        ?.slice('data: '.length)
    : text
  const { result } = JSON.parse(json ?? '{}')
  check(response.ok && result !== undefined, 'la chiamata non dà un risultato', [response.status, text])
  return result
}

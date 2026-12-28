import type { Connector } from './connector.ts'
import { acceptsReturn, isLoopbackUrl, readClient } from './connector-client.ts'
import { createCode } from './connector-grant.ts'

export type Decision = 'allow' | 'deny' | undefined

export type Authorization =
  | { kind: 'refused' }
  | { kind: 'consent'; clientHost: string; returnHost: string; local: boolean }
  | { kind: 'return'; href: string; granted: boolean }

const CHALLENGE = /^[\w-]{43}$/

function requestError(connector: Connector, params: URLSearchParams): string | undefined {
  if (params.get('response_type') !== 'code') return 'unsupported_response_type'
  const challenge = params.get('code_challenge') ?? ''
  if (params.get('code_challenge_method') !== 'S256' || !CHALLENGE.test(challenge)) return 'invalid_request'
  return (params.get('resource') ?? connector.resource) === connector.resource ? undefined : 'invalid_target'
}

export function readDecision(value: unknown): Decision {
  return value === 'allow' || value === 'deny' ? value : undefined
}

export async function authorize(
  connector: Connector,
  email: string,
  params: URLSearchParams,
  decision: Decision,
): Promise<Authorization> {
  const client = await readClient(params.get('client_id'))
  const redirect = params.get('redirect_uri')
  // [HARD] Un ritorno che il documento del client non elenca non si segue nemmeno con un errore (RFC 6749 § 4.1.2.1).
  if (!client || !acceptsReturn(client, redirect)) return { kind: 'refused' }

  const back = (answer: Record<string, string>): Authorization => {
    const url = new URL(redirect)
    for (const [name, value] of Object.entries(answer)) url.searchParams.set(name, value)
    const state = params.get('state')
    if (state !== null) url.searchParams.set('state', state)
    url.searchParams.set('iss', connector.issuer)
    return { kind: 'return', href: url.href, granted: 'code' in answer }
  }

  const error = requestError(connector, params) ?? (decision === 'deny' ? 'access_denied' : undefined)
  if (error) return back({ error })
  if (decision === 'allow') {
    const challenge = params.get('code_challenge') ?? ''
    return back({ code: createCode(connector, { email, client: client.id, redirect, challenge }) })
  }
  return {
    kind: 'consent',
    clientHost: new URL(client.id).host,
    returnHost: new URL(redirect).host,
    local: isLoopbackUrl(redirect),
  }
}

import type { APIRoute } from 'astro'

import { type Connector, currentConnector, inactiveConnector } from './connector.ts'
import { redeemCode, renew, type TokenSet } from './connector-grant.ts'

type TokenAnswer = TokenSet | { error: string }

function exchange(connector: Connector, form: FormData): TokenAnswer {
  const read = (name: string) => {
    const value = form.get(name)
    return typeof value === 'string' && value !== '' ? value : undefined
  }
  const grantType = read('grant_type')
  const client = read('client_id')
  if (!grantType || !client) return { error: 'invalid_request' }
  if ((read('resource') ?? connector.resource) !== connector.resource) return { error: 'invalid_target' }
  if (grantType === 'authorization_code') {
    const [code, redirect, verifier] = [read('code'), read('redirect_uri'), read('code_verifier')]
    if (!code || !redirect || !verifier) return { error: 'invalid_request' }
    return redeemCode(connector, { code, client, redirect, verifier }) ?? { error: 'invalid_grant' }
  }
  if (grantType === 'refresh_token') {
    const token = read('refresh_token')
    if (!token) return { error: 'invalid_request' }
    return renew(connector, token, client) ?? { error: 'invalid_grant' }
  }
  return { error: 'unsupported_grant_type' }
}

export const POST: APIRoute = async ({ request, url }) => {
  const connector = currentConnector(url)
  if (!connector) return inactiveConnector()
  const form = await request.formData().catch(() => undefined)
  const answer: TokenAnswer = form ? exchange(connector, form) : { error: 'invalid_request' }
  return Response.json(answer, {
    status: 'error' in answer ? 400 : 200,
    headers: { 'cache-control': 'no-store' },
  })
}

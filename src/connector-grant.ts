import { createHash, randomUUID } from 'node:crypto'

import type { Connector } from './connector.ts'
import { now, openToken, signToken, type TokenClaims } from './signed-token.ts'

export const CODE_TTL_SECONDS = 60
export const ACCESS_TTL_SECONDS = 60 * 60
export const CONNECTION_TTL_SECONDS = 90 * 24 * 60 * 60

interface ConnectorClaims extends TokenClaims {
  client: string
  resource: string
}

interface CodeClaims extends ConnectorClaims {
  purpose: 'connector-code'
  redirect: string
  challenge: string
  until: number
}

interface AccessClaims extends ConnectorClaims {
  purpose: 'connector-access'
}

interface RefreshClaims extends ConnectorClaims {
  purpose: 'connector-refresh'
  id: string
}

export interface TokenSet {
  access_token: string
  token_type: 'Bearer'
  expires_in: number
  refresh_token: string
}

export interface CodeRequest {
  email: string
  client: string
  redirect: string
  challenge: string
}

function open<T extends ConnectorClaims>(connector: Connector, purpose: T['purpose'], token: string): T | undefined {
  const claims = openToken<T>(connector.secret, purpose, token)
  if (!claims || claims.resource !== connector.resource) return undefined
  return connector.access.allowed.has(claims.email) ? claims : undefined
}

export function createCode(connector: Connector, request: CodeRequest): string {
  const start = now()
  return signToken<CodeClaims>(connector.secret, {
    purpose: 'connector-code',
    ...request,
    resource: connector.resource,
    exp: start + CODE_TTL_SECONDS,
    until: start + CONNECTION_TTL_SECONDS,
  })
}

function issue(connector: Connector, email: string, client: string, until: number): TokenSet {
  const start = now()
  const exp = Math.min(start + ACCESS_TTL_SECONDS, until)
  const grant = { email, client, resource: connector.resource }
  return {
    access_token: signToken<AccessClaims>(connector.secret, { purpose: 'connector-access', ...grant, exp }),
    token_type: 'Bearer',
    expires_in: exp - start,
    refresh_token: signToken<RefreshClaims>(connector.secret, {
      purpose: 'connector-refresh',
      ...grant,
      exp: until,
      id: randomUUID(),
    }),
  }
}

export function challengeOf(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url')
}

export interface CodeExchange {
  code: string
  client: string
  redirect: string
  verifier: string
}

export function redeemCode(connector: Connector, exchange: CodeExchange): TokenSet | undefined {
  const claims = open<CodeClaims>(connector, 'connector-code', exchange.code)
  if (!claims || claims.client !== exchange.client || claims.redirect !== exchange.redirect) return undefined
  if (claims.challenge !== challengeOf(exchange.verifier)) return undefined
  return issue(connector, claims.email, claims.client, claims.until)
}

export function renew(connector: Connector, token: string, client: string): TokenSet | undefined {
  const claims = open<RefreshClaims>(connector, 'connector-refresh', token)
  return claims?.client === client ? issue(connector, claims.email, client, claims.exp) : undefined
}

export function readBearer(connector: Connector, token: string | undefined): string | undefined {
  return token === undefined ? undefined : open<AccessClaims>(connector, 'connector-access', token)?.email
}

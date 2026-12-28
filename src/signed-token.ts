import { createHmac, timingSafeEqual } from 'node:crypto'

export interface TokenClaims {
  purpose: string
  email: string
  exp: number
}

export function now(): number {
  return Math.floor(Date.now() / 1000)
}

function signature(secret: string, body: string): Buffer {
  return createHmac('sha256', secret).update(body).digest()
}

export function signToken<T extends TokenClaims>(secret: string, claims: T): string {
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url')
  return `${body}.${signature(secret, body).toString('base64url')}`
}

function parseClaims(body: string): TokenClaims | undefined {
  try {
    const value: unknown = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
    const claims = value as Partial<TokenClaims>
    if (typeof claims.email !== 'string' || typeof claims.exp !== 'number') return undefined
    return claims as TokenClaims
  } catch {
    return undefined
  }
}

export function openToken<T extends TokenClaims>(secret: string, purpose: T['purpose'], token: unknown): T | undefined {
  if (typeof token !== 'string') return undefined
  const [body, mac, ...rest] = token.split('.')
  if (!body || !mac || rest.length > 0) return undefined
  const expected = signature(secret, body)
  const given = Buffer.from(mac, 'base64url')
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return undefined
  const claims = parseClaims(body)
  return claims?.purpose === purpose && claims.exp > now() ? (claims as T) : undefined
}

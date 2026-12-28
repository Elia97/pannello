import process from 'node:process'

import { now, openToken, signToken, type TokenClaims } from './signed-token.ts'

export const LINK_TTL_SECONDS = 15 * 60
export const SESSION_TTL_SECONDS = 8 * 60 * 60
export const SESSION_COOKIE = 'pannello_sessione'
// Astro serve le Action chiamate dal browser su /_actions/, fuori dalla rotta del pannello.
const SESSION_PATH = '/'
export const MIN_SECRET_LENGTH = 32
const CONNECT_PARAM = 'autorizza'
const MAX_CONNECT_LENGTH = 4_096
const CONNECT_FIELDS = [
  'response_type',
  'client_id',
  'redirect_uri',
  'code_challenge',
  'code_challenge_method',
  'state',
  'resource',
  'scope',
]

export interface AccessConfig {
  secret: string
  allowed: ReadonlySet<string>
  from: string
  brevoKey: string | undefined
}

interface AccessClaims extends TokenClaims {
  purpose: 'link' | 'session'
}

export interface CookieJar {
  get(name: string): { value: string } | undefined
  set(name: string, value: string, options: Record<string, unknown>): void
  delete(name: string, options: Record<string, unknown>): void
}

export function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isEmail(value: string): boolean {
  return EMAIL.test(value)
}

export function readAccessConfig(env: Record<string, string | undefined> = process.env): AccessConfig | undefined {
  const { PANEL_SESSION_SECRET: secret, PANEL_ALLOWED_EMAILS: list, PANEL_EMAIL_FROM: from, BREVO_API_KEY } = env
  const allowed = new Set((list ?? '').split(',').map(normalizeEmail).filter(Boolean))
  if (!(secret && secret.length >= MIN_SECRET_LENGTH && allowed.size > 0 && from)) return undefined
  return { secret, allowed, from, brevoKey: BREVO_API_KEY || undefined }
}

function sign(config: AccessConfig, purpose: AccessClaims['purpose'], email: string, ttl: number): string {
  return signToken<AccessClaims>(config.secret, { purpose, email, exp: now() + ttl })
}

function verify(config: AccessConfig, purpose: AccessClaims['purpose'], token: unknown): string | undefined {
  const claims = openToken<AccessClaims>(config.secret, purpose, token)
  return claims && config.allowed.has(claims.email) ? claims.email : undefined
}

export function createLinkToken(config: AccessConfig, email: string): string {
  return sign(config, 'link', email, LINK_TTL_SECONDS)
}

export function verifyLinkToken(config: AccessConfig, token: unknown): string | undefined {
  return verify(config, 'link', token)
}

export function readSession(config: AccessConfig | undefined, cookies: CookieJar): string | undefined {
  return config ? verify(config, 'session', cookies.get(SESSION_COOKIE)?.value) : undefined
}

export function startSession(config: AccessConfig, cookies: CookieJar, email: string): void {
  cookies.set(SESSION_COOKIE, sign(config, 'session', email, SESSION_TTL_SECONDS), {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: SESSION_PATH,
    maxAge: SESSION_TTL_SECONDS,
  })
}

export function endSession(cookies: CookieJar): void {
  cookies.delete(SESSION_COOKIE, { path: SESSION_PATH })
}

export function underRoute(route: string, name: string): string {
  return `${route.replace(/\/$/, '')}/${name}`
}

export function loginPath(route: string): string {
  return underRoute(route, 'accesso')
}

// [HARD] Astro esegue l'Action nominata da `_action` a ogni POST di una pagina, prima di renderla
// (astro/dist/actions/handler.js): da un link esterno passano soltanto i parametri di OAuth.
export function connectFields(params: URLSearchParams): string {
  const known = CONNECT_FIELDS.map((name) => [name, params.get(name)] as const)
  return new URLSearchParams(known.filter((field): field is [string, string] => field[1] !== null)).toString()
}

export function connectRequest(params: URLSearchParams): string | undefined {
  const request = params.get(CONNECT_PARAM)
  if (!request || request.length > MAX_CONNECT_LENGTH) return undefined
  return connectFields(new URLSearchParams(request)) || undefined
}

export function connectQuery(request: string | undefined): string {
  return request === undefined ? '' : new URLSearchParams({ [CONNECT_PARAM]: request }).toString()
}

export function accessLink(base: string, route: string, token: string, request?: string): string {
  const url = new URL(loginPath(route), base)
  url.searchParams.set('link', token)
  if (request !== undefined) url.searchParams.set(CONNECT_PARAM, request)
  return url.href
}

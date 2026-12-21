import { createHmac, timingSafeEqual } from 'node:crypto'
import process from 'node:process'

export const LINK_TTL_SECONDS = 15 * 60
export const SESSION_TTL_SECONDS = 8 * 60 * 60
export const SESSION_COOKIE = 'pannello_sessione'
// Astro serve le Action chiamate dal browser su /_actions/, fuori dalla rotta del pannello.
const SESSION_PATH = '/'
const MIN_SECRET_LENGTH = 32

export interface AccessConfig {
  secret: string
  allowed: ReadonlySet<string>
  from: string
  brevoKey: string | undefined
}

type Purpose = 'link' | 'session'

interface TokenPayload {
  purpose: Purpose
  email: string
  exp: number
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

function now(): number {
  return Math.floor(Date.now() / 1000)
}

function signature(secret: string, body: string): Buffer {
  return createHmac('sha256', secret).update(body).digest()
}

function sign(config: AccessConfig, purpose: Purpose, email: string, ttl: number): string {
  const payload: TokenPayload = { purpose, email, exp: now() + ttl }
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${body}.${signature(config.secret, body).toString('base64url')}`
}

function parsePayload(body: string): TokenPayload | undefined {
  try {
    const value: unknown = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
    const payload = value as Partial<TokenPayload>
    if (typeof payload.email !== 'string' || typeof payload.exp !== 'number') return undefined
    return payload as TokenPayload
  } catch {
    return undefined
  }
}

function verify(config: AccessConfig, purpose: Purpose, token: unknown): string | undefined {
  if (typeof token !== 'string') return undefined
  const [body, mac, ...rest] = token.split('.')
  if (!body || !mac || rest.length > 0) return undefined
  const expected = signature(config.secret, body)
  const given = Buffer.from(mac, 'base64url')
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return undefined
  const payload = parsePayload(body)
  if (!payload || payload.purpose !== purpose || payload.exp <= now()) return undefined
  return config.allowed.has(payload.email) ? payload.email : undefined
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

export function loginPath(route: string): string {
  return `${route.replace(/\/$/, '')}/accesso`
}

export function accessLink(base: string, route: string, token: string): string {
  const url = new URL(loginPath(route), base)
  url.searchParams.set('link', token)
  return url.href
}

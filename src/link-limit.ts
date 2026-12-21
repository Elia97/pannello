import { LINK_TTL_SECONDS } from './access.ts'

export const MAX_LINKS = 5
const WINDOW_MS = LINK_TTL_SECONDS * 1000
const sent = new Map<string, number[]>()

export function takeLink(email: string): boolean {
  const now = Date.now()
  const recent = (sent.get(email) ?? []).filter((time) => now - time < WINDOW_MS)
  const allowed = recent.length < MAX_LINKS
  sent.set(email, allowed ? [...recent, now] : recent)
  return allowed
}

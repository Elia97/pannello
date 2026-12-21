export interface ThemeOptions {
  accent?: string | undefined
  logo?: string | undefined
  name?: string | undefined
}

export interface PanelTheme {
  accent: string
  accentForeground: string
  accentText: string
  accentSoft: string
  accentRing: string
  logo: string | null
  name: string | null
  initials: string | null
}

export const DEFAULT_ACCENT = '#171717'
const WHITE = '#ffffff'
const BLACK = '#000000'
export const MUTED = '#f5f5f5'
const SOFT_SHARE = 0.1
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

function channels(hex: string): [number, number, number] {
  const digits = hex.length === 4 ? [...hex.slice(1)].map((digit) => digit + digit) : hex.slice(1).match(/../g)
  const [r = 0, g = 0, b = 0] = (digits ?? []).map((pair) => Number.parseInt(pair, 16) / 255)
  return [r, g, b]
}

// Luminanza relativa e rapporto di contrasto: WCAG 2.2, definizioni «relative luminance» e «contrast ratio».
function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0)
}

export function contrast(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a)
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05)
}

export function accentForeground(accent: string): string {
  return contrast(accent, WHITE) >= contrast(accent, BLACK) ? WHITE : BLACK
}

export function accentSoft(accent: string): string {
  const mixed = channels(accent).map((channel) => Math.round((channel * SOFT_SHARE + 1 - SOFT_SHARE) * 255))
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

// 4,5:1 è la soglia WCAG 2.2 AA per il testo normale (criterio 1.4.3).
export function accentText(accent: string): string {
  return contrast(accent, accentSoft(accent)) >= 4.5 ? accent.toLowerCase() : BLACK
}

// 3:1 è la soglia WCAG 2.2 AA per un indicatore di focus (criterio 1.4.11).
export function accentRing(accent: string): string {
  return contrast(accent, MUTED) >= 3 ? accent.toLowerCase() : BLACK
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  return words
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('')
}

function siteHost(site: string | undefined): string | null {
  if (!site) return null
  return new URL(site).hostname.replace(/^www\./, '')
}

export function panelTheme(options: ThemeOptions, site?: string): PanelTheme {
  const accent = options.accent ?? DEFAULT_ACCENT
  if (!HEX.test(accent)) {
    throw new Error(`@elia97/pannello: l'accento «${accent}» non è un colore esadecimale, come #9a3412 o #93c.`)
  }
  const name = options.name?.trim() || siteHost(site)
  return {
    accent: accent.toLowerCase(),
    accentForeground: accentForeground(accent),
    accentText: accentText(accent),
    accentSoft: accentSoft(accent),
    accentRing: accentRing(accent),
    logo: options.logo ?? null,
    name,
    initials: name ? initials(name) : null,
  }
}

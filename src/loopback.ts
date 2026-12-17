const LOOPBACK_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]'])

// Stesso criterio del loopback-guard dei siti con Keystatic: ngrok aggiunge X-Forwarded-For a ogni
// richiesta che inoltra (ngrok.com/docs/universal-gateway/http).
export function isDirectLocalRequest(headers: Headers): boolean {
  const host = headers.get('host') ?? undefined
  if (host === undefined || !URL.canParse(`http://${host}`)) return false
  return LOOPBACK_HOSTNAMES.has(new URL(`http://${host}`).hostname) && !headers.has('x-forwarded-for')
}

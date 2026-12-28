import { vi } from 'vitest'

import { type Connector, readConnector } from '../src/connector.ts'
import { challengeOf } from '../src/connector-grant.ts'

export const EDITOR = 'editor@example.com'
export const CLIENT = 'https://claude.ai/oauth/test-client'
export const CALLBACK = 'https://claude.ai/api/mcp/auth_callback'
export const VERIFIER = 'a-verifier-that-is-at-least-43-characters-long'
export const CONNECTOR_ENV = {
  PANEL_SESSION_SECRET: 'a-secret-that-is-at-least-32-chars-long',
  PANEL_ALLOWED_EMAILS: `${EDITOR}, other@example.com`,
  PANEL_EMAIL_FROM: 'panel@example.com',
  PANEL_CONNECTOR_SECRET: 'another-secret-of-at-least-32-characters',
}

export function connector(env: Record<string, string> = {}, base = 'https://site.example'): Connector {
  return readConnector({ route: '/pannello', base }, { ...CONNECTOR_ENV, ...env }) as Connector
}

export function stubConnectorEnv(): void {
  for (const [name, value] of Object.entries(CONNECTOR_ENV)) vi.stubEnv(name, value)
}

export const codeRequest = {
  email: EDITOR,
  client: CLIENT,
  redirect: CALLBACK,
  challenge: challengeOf(VERIFIER),
}

export function stubClientDocument(document: unknown = { client_id: CLIENT, redirect_uris: [CALLBACK] }) {
  const fetched = vi.fn(async (_url: string, _init?: RequestInit) => Response.json(document))
  vi.stubGlobal('fetch', fetched)
  return fetched
}

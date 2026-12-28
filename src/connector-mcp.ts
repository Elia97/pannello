import { collections, languages, pages } from 'virtual:pannello/sections'
import { createMcpHandler } from '@modelcontextprotocol/server'
import type { APIRoute } from 'astro'

import { type Connector, currentConnector, inactiveConnector } from './connector.ts'
import { CLAUDE_ORIGIN } from './connector-client.ts'
import { readBearer } from './connector-grant.ts'
import { connectorServer } from './connector-tools.ts'
import { canEdit, resolveStore } from './store.ts'

function bearerToken(headers: Headers): string | undefined {
  return /^Bearer +(\S+)$/i.exec(headers.get('authorization') ?? '')?.[1]
}

function challenge({ metadataUrl }: Connector, refused: boolean): Response {
  const error = refused ? 'error="invalid_token", ' : ''
  return Response.json(
    { error: refused ? 'invalid_token' : 'unauthorized' },
    { status: 401, headers: { 'www-authenticate': `Bearer ${error}resource_metadata="${metadataUrl}"` } },
  )
}

export const ALL: APIRoute = async (context) => {
  const connector = currentConnector(context.url)
  if (!connector) return inactiveConnector()
  const { headers } = context.request
  const origin = headers.get('origin')
  if (origin !== null && origin !== connector.issuer && origin !== CLAUDE_ORIGIN) {
    return new Response(null, { status: 403 })
  }
  const token = bearerToken(headers)
  const editor = { dev: import.meta.env.DEV, signedIn: readBearer(connector, token) !== undefined }
  if (!canEdit(context, editor)) return challenge(connector, token !== undefined)
  const store = resolveStore(context, editor)
  const source = { store, pages, collections, languages, panelUrl: connector.panelUrl }
  const handler = createMcpHandler(() => connectorServer(source), {
    // Una funzione serverless non tiene aperto un flusso di notifiche.
    maxSubscriptions: 0,
    onerror: (error) => console.warn('[panel:connector]', error.message),
  })
  return handler.fetch(context.request)
}

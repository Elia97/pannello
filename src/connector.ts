import process from 'node:process'
import { route, site } from 'virtual:pannello/sections'

import { type AccessConfig, MIN_SECRET_LENGTH, readAccessConfig } from './access.ts'
import { connectorPaths, RESOURCE_METADATA } from './connector-paths.ts'

export interface Connector {
  secret: string
  access: AccessConfig
  issuer: string
  resource: string
  panelUrl: string
  authorizeUrl: string
  tokenUrl: string
  metadataUrl: string
}

interface ConnectorSite {
  route: string
  base: string | null
}

export function readConnector(
  { route, base }: ConnectorSite,
  env: Record<string, string | undefined> = process.env,
): Connector | undefined {
  const access = readAccessConfig(env)
  const secret = env.PANEL_CONNECTOR_SECRET
  if (!(access && base && secret && secret.length >= MIN_SECRET_LENGTH)) return undefined
  const { origin } = new URL(base)
  const paths = connectorPaths(route)
  return {
    secret,
    access,
    issuer: origin,
    resource: `${origin}${paths.mcp}`,
    panelUrl: `${origin}${route}`,
    authorizeUrl: `${origin}${paths.authorize}`,
    tokenUrl: `${origin}${paths.token}`,
    metadataUrl: `${origin}${RESOURCE_METADATA}${paths.mcp}`,
  }
}

export function currentConnector(url: URL): Connector | undefined {
  return readConnector({ route, base: import.meta.env.DEV ? url.origin : site })
}

export function inactiveConnector(): Response {
  return new Response(null, { status: 404 })
}

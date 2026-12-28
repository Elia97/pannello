import { underRoute } from './access.ts'

export const RESOURCE_METADATA = '/.well-known/oauth-protected-resource'
export const SERVER_METADATA = '/.well-known/oauth-authorization-server'

export interface ConnectorPaths {
  mcp: string
  authorize: string
  token: string
}

export function connectorPaths(route: string): ConnectorPaths {
  return {
    mcp: underRoute(route, 'mcp'),
    authorize: underRoute(route, 'autorizza'),
    token: underRoute(route, 'token'),
  }
}

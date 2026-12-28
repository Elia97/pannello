import type { APIRoute } from 'astro'

import { type Connector, currentConnector, inactiveConnector } from './connector.ts'
import { RESOURCE_METADATA } from './connector-paths.ts'
import { messages } from './messages.ts'

export function resourceMetadata(connector: Connector) {
  return {
    resource: connector.resource,
    authorization_servers: [connector.issuer],
    bearer_methods_supported: ['header'],
    resource_name: messages.panelName,
  }
}

export function serverMetadata(connector: Connector) {
  return {
    issuer: connector.issuer,
    authorization_endpoint: connector.authorizeUrl,
    token_endpoint: connector.tokenUrl,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
  }
}

export const GET: APIRoute = ({ url }) => {
  const connector = currentConnector(url)
  if (!connector) return inactiveConnector()
  const metadata = url.pathname.startsWith(RESOURCE_METADATA) ? resourceMetadata : serverMetadata
  return Response.json(metadata(connector))
}

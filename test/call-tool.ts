import { InMemoryTransport } from '@modelcontextprotocol/server'
import { expect, vi } from 'vitest'

import { type ConnectorSource, connectorServer } from '../src/connector-tools.ts'

type Source = Omit<ConnectorSource, 'panelUrl'>

export const PANEL_URL = 'https://site.example/pannello'

export async function callTool(source: Source, name: string, args: Record<string, unknown> = {}) {
  const [client, server] = InMemoryTransport.createLinkedPair()
  const answers: Record<string, unknown>[] = []
  client.onmessage = (message) => void answers.push(message as Record<string, unknown>)
  await connectorServer({ ...source, panelUrl: PANEL_URL }).connect(server)
  await client.start()
  const clientInfo = { name: 'test', version: '1.0.0' }
  const initialize = { protocolVersion: '2025-11-25', capabilities: {}, clientInfo }
  await client.send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: initialize })
  await client.send({ jsonrpc: '2.0', method: 'notifications/initialized' })
  await client.send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } })
  await vi.waitFor(() => expect(answers).toHaveLength(2))
  return answers[1]?.result as { isError?: boolean; content: { text: string }[] }
}

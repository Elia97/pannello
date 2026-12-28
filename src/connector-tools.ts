import { type CallToolResult, McpServer } from '@modelcontextprotocol/server'

import { type ContentSource, summarizeContent } from './content-list.ts'
import { messages } from './messages.ts'

export type ConnectorSource = Omit<ContentSource, 'store'> & { store: ContentSource['store'] | undefined }

function failed(text: string): CallToolResult {
  return { isError: true, content: [{ type: 'text', text }] }
}

// [HARD] L'SDK manda al client il message di un errore che esce dallo strumento (createToolError in
// @modelcontextprotocol/server).
async function answer(name: string, run: () => Promise<unknown>): Promise<CallToolResult> {
  try {
    return { content: [{ type: 'text', text: JSON.stringify(await run()) }] }
  } catch (error) {
    console.error(`[panel:connector] ${name} failed:`, error)
    return failed(messages.unexpected)
  }
}

export function connectorServer({ store, ...source }: ConnectorSource): McpServer {
  const server = new McpServer(
    { name: 'pannello', title: messages.panelName, version: '1.0.0' },
    { capabilities: { tools: { listChanged: false } }, instructions: messages.connectorInstructions },
  )
  server.registerTool(
    'list_content',
    {
      title: messages.listContentTitle,
      description: messages.listContentDescription,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () =>
      store ? answer('list_content', () => summarizeContent({ store, ...source })) : failed(messages.inactive),
  )
  return server
}

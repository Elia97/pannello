import { type CallToolResult, McpServer } from '@modelcontextprotocol/server'
import { z } from 'astro/zod'

import { type ContentSource, summarizeContent } from './content-list.ts'
import { MAX_CONTENTS, readContentsText } from './content-read.ts'
import { messages } from './messages.ts'
import { PanelError, requireStore } from './save.ts'

export type ConnectorSource = Omit<ContentSource, 'store'> & { store: ContentSource['store'] | undefined }

const READ_ONLY = { readOnlyHint: true, openWorldHint: false }

const readInput = z.strictObject({
  contents: z
    .array(
      z.strictObject({
        page: z.string().optional(),
        section: z.string().optional(),
        collection: z.string().optional(),
        entry: z.string().optional(),
      }),
    )
    .min(1)
    .max(MAX_CONTENTS)
    .describe(messages.readContentContents),
  lang: z.string().optional().describe(messages.readContentLang),
})

export function connectorServer({ store, ...rest }: ConnectorSource): McpServer {
  const server = new McpServer(
    { name: 'pannello', title: messages.panelName, version: '1.0.0' },
    { capabilities: { tools: { listChanged: false } }, instructions: messages.connectorInstructions },
  )

  // [HARD] L'SDK manda al client il message di un errore che esce dallo strumento (createToolError in
  // @modelcontextprotocol/server): fuori va soltanto quello di un PanelError, scritto per chi legge.
  async function answer(name: string, run: (source: ContentSource) => Promise<string>): Promise<CallToolResult> {
    try {
      return { content: [{ type: 'text', text: await run({ store: requireStore(store), ...rest }) }] }
    } catch (error) {
      const known = error instanceof PanelError
      if (!known) console.error(`[panel:connector] ${name} failed:`, error)
      return { isError: true, content: [{ type: 'text', text: known ? error.message : messages.unexpected }] }
    }
  }

  server.registerTool(
    'list_content',
    { title: messages.listContentTitle, description: messages.listContentDescription, annotations: READ_ONLY },
    () => answer('list_content', async (source) => JSON.stringify(await summarizeContent(source))),
  )
  server.registerTool(
    'read_content',
    {
      title: messages.readContentTitle,
      description: messages.readContentDescription,
      inputSchema: readInput,
      annotations: READ_ONLY,
    },
    (request) => answer('read_content', (source) => readContentsText(source, request)),
  )
  return server
}

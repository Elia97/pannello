import { type CallToolResult, McpServer } from '@modelcontextprotocol/server'
import { z } from 'astro/zod'

import { type ContentSource, summarizeContent } from './content-list.ts'
import { MAX_CONTENTS, readContentsText } from './content-read.ts'
import { saveRequested } from './content-save.ts'
import { messages } from './messages.ts'
import { PanelError, previewContent, requireStore } from './save.ts'

export type ConnectorSource = Omit<ContentSource, 'store'> & {
  store: ContentSource['store'] | undefined
  panelUrl: string
}

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, openWorldHint: false }
const OVERWRITES = { readOnlyHint: false, destructiveHint: true, openWorldHint: false }

const address = {
  page: z.string().optional(),
  section: z.string().optional(),
  collection: z.string().optional(),
  entry: z.string().optional(),
}

const readInput = z.strictObject({
  contents: z.array(z.strictObject(address)).min(1).max(MAX_CONTENTS).describe(messages.readContentContents),
  lang: z.string().optional().describe(messages.readContentLang),
})

const saveInput = z.strictObject({
  contents: z
    .array(
      z.strictObject({
        ...address,
        lang: z.string().optional().describe(messages.saveContentLang),
        sha: z.string().optional().describe(messages.saveContentSha),
        create: z.literal(true).optional().describe(messages.saveContentCreate),
        values: z.record(z.string(), z.unknown()).optional().describe(messages.saveContentValues),
        body: z.string().optional().describe(messages.saveContentBody),
      }),
    )
    .min(1)
    .max(MAX_CONTENTS)
    .describe(messages.saveContentContents),
})

export function connectorServer({ store, panelUrl, ...rest }: ConnectorSource): McpServer {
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
  server.registerTool(
    'save_content',
    {
      title: messages.saveContentTitle,
      description: messages.saveContentDescription,
      inputSchema: saveInput,
      annotations: OVERWRITES,
    },
    (request) =>
      answer('save_content', async (source) =>
        JSON.stringify({ contents: await saveRequested(source, request), panel: panelUrl }),
      ),
  )
  server.registerTool(
    'preview_status',
    { title: messages.previewStatusTitle, description: messages.previewStatusDescription, annotations: READ_ONLY },
    () =>
      answer('preview_status', async (source) =>
        JSON.stringify({ state: 'none', ...(await previewContent(source.store)), panel: panelUrl }),
      ),
  )
  return server
}

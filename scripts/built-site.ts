import { generateKeyPairSync } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'

import { accessLink, createLinkToken, readAccessConfig, SESSION_COOKIE } from '../src/access.ts'

const [siteArg, port = '4399'] = process.argv.slice(2)
if (!siteArg) throw new Error('uso: <script> <cartella del sito costruito> [porta]')
const site = resolve(siteArg)
export const origin = `http://localhost:${port}`
export const editor = 'editor@example.com'

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
Object.assign(process.env, {
  HOST: 'localhost',
  PORT: port,
  PANEL_SESSION_SECRET: 'pack-test-secret-of-at-least-32-characters',
  PANEL_ALLOWED_EMAILS: editor,
  PANEL_EMAIL_FROM: 'panel@example.com',
  PANEL_CONNECTOR_SECRET: 'pack-test-connector-secret-of-32-characters',
  PANEL_GITHUB_APP_ID: '1',
  PANEL_GITHUB_INSTALLATION_ID: '2',
  PANEL_GITHUB_PRIVATE_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  PANEL_GITHUB_REPO: 'owner/site',
})

function listing(expression: string) {
  const folder = join(site, expression.slice(expression.indexOf(':') + 1))
  const files = existsSync(folder) ? readdirSync(folder, { withFileTypes: true }).filter((item) => item.isFile()) : []
  return files.map(({ name }) => ({
    name,
    type: 'blob',
    object: { oid: 'blob', text: readFileSync(join(folder, name), 'utf8') },
  }))
}

function github(path: string, body: string): unknown {
  if (path.endsWith('/access_tokens')) return { token: 'token', expires_at: '2999-01-01T00:00:00Z' }
  if (path === '/graphql')
    return { data: { repository: { object: { entries: listing(JSON.parse(body).variables.expression) } } } }
  if (path === '/repos/owner/site/git/ref/heads/main') return { object: { sha: 'head' } }
  const file = join(site, path.replace('/repos/owner/site/contents/', ''))
  return path.includes('/contents/') && existsSync(file)
    ? { content: readFileSync(file).toString('base64'), sha: 'blob' }
    : undefined
}

export const client = {
  client_id: 'https://claude.ai/oauth/pack-test',
  redirect_uris: ['https://claude.ai/api/mcp/auth_callback', 'http://localhost/callback'],
}

export const network = globalThis.fetch
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input)
  if (url.href === client.client_id) return Response.json(client)
  if (url.origin !== 'https://api.github.com') return network(input, init)
  const answer = github(url.pathname, String(init?.body))
  return Response.json(answer ?? { message: 'Not Found' }, { status: answer ? 200 : 404 })
}

await import(pathToFileURL(join(site, 'dist/server/entry.mjs')).href)

const access = readAccessConfig()
if (!access) throw new Error('accesso non configurato')
const link = createLinkToken(access, editor)

export function loginLink(request?: string): string {
  return accessLink(origin, '/pannello', link, request)
}

export async function openSession(login = loginLink()): Promise<{ cookie: string; location: string }> {
  const page = await (await network(login)).text()
  const action = /<form\b[^>]* action="([^"]+)"/.exec(page)?.[1]?.replaceAll('&#38;', '&').replaceAll('&amp;', '&')
  if (!action) throw new Error('la pagina del link non ha il modulo d’accesso')
  const response = await network(new URL(action, login), {
    method: 'POST',
    headers: { origin },
    body: new URLSearchParams({ link }),
    redirect: 'manual',
  })
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith(SESSION_COOKIE))
  if (!cookie) throw new Error(`l’accesso non apre la sessione: ${response.status}`)
  return { cookie: cookie.split(';')[0] ?? '', location: response.headers.get('location') ?? '' }
}

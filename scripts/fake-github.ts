import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const REPO = '/repos/owner/site'

const beforeSaving: Record<string, unknown> = {
  [`${REPO}/git/ref/heads/main`]: { object: { sha: 'head' } },
}
const afterSaving: Record<string, unknown> = {
  [`${REPO}/git/ref/heads/content/pannello`]: { object: { sha: 'commit' } },
  [`${REPO}/pulls`]: [],
  [`${REPO}/git/commits/commit`]: { tree: { sha: 'tree' } },
  [`${REPO}/deployments`]: [{ id: 1 }],
  [`${REPO}/deployments/1/statuses`]: [{ state: 'success', environment_url: 'https://preview.example' }],
}
const written: Record<string, unknown> = {
  [`POST ${REPO}/git/refs`]: { ref: 'refs/heads/content/pannello' },
  [`POST ${REPO}/git/trees`]: { sha: 'tree' },
  [`POST ${REPO}/git/commits`]: { sha: 'commit' },
  [`PATCH ${REPO}/git/refs/heads/content/pannello`]: {},
}

export const writes: { call: string; body: Record<string, unknown> }[] = []

function listing(site: string, body: string): unknown {
  const { expression } = JSON.parse(body).variables
  const folder = join(site, expression.slice(expression.indexOf(':') + 1))
  const files = existsSync(folder) ? readdirSync(folder, { withFileTypes: true }).filter((item) => item.isFile()) : []
  const entries = files.map(({ name }) => ({
    name,
    type: 'blob',
    object: { oid: 'blob', text: readFileSync(join(folder, name), 'utf8') },
  }))
  return { data: { repository: { object: { entries } } } }
}

function contentFile(site: string, path: string): unknown {
  const [, name] = path.split(`${REPO}/contents/`)
  const file = name && join(site, name)
  return file && existsSync(file) ? { content: readFileSync(file).toString('base64'), sha: 'blob' } : undefined
}

function read(site: string, path: string): unknown {
  const known = { ...beforeSaving, ...(writes.length > 0 && afterSaving) }
  return known[path] ?? contentFile(site, path)
}

function write(call: string, body: string): unknown {
  writes.push({ call, body: JSON.parse(body) })
  return written[call]
}

function answerTo(site: string, path: string, { method = 'GET', body }: RequestInit): unknown {
  if (path === '/graphql') return listing(site, String(body))
  const call = `${method} ${path}`
  return call in written ? write(call, String(body)) : read(site, path)
}

export function fakeGitHub(site: string, path: string, init: RequestInit = {}): Response {
  if (path.endsWith('/access_tokens')) return Response.json({ token: 'token', expires_at: '2999-01-01T00:00:00Z' })
  const answer = answerTo(site, path, init)
  return Response.json(answer ?? { message: 'Not Found' }, { status: answer ? 200 : 404 })
}

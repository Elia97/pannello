import { generateKeyPairSync } from 'node:crypto'
import { vi } from 'vitest'

import { createGitHubStore } from '../src/github.ts'
import { readGitHubConfig } from '../src/github-client.ts'

const keys = generateKeyPairSync('rsa', { modulusLength: 2048 })
export const publicKey = keys.publicKey
export const PEM = keys.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()

export const ENV = {
  PANEL_GITHUB_APP_ID: '123',
  PANEL_GITHUB_INSTALLATION_ID: '456',
  PANEL_GITHUB_PRIVATE_KEY: PEM.replaceAll('\n', '\\n'),
  PANEL_GITHUB_REPO: 'owner/site',
}

export type Route = (body: unknown) => { status: number; body?: unknown }
interface Call {
  method: string
  path: string
  auth: string | null
  body: unknown
}

export function fakeGitHub(routes: Record<string, Route>) {
  const calls: Call[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const path = url.replace('https://api.github.com', '')
    const method = init.method ?? 'GET'
    const body = init.body === undefined ? undefined : JSON.parse(String(init.body))
    calls.push({ method, path, auth: new Headers(init.headers).get('authorization'), body })
    const route = routes[`${method} ${path}`]
    const result = route ? route(body) : { status: 404, body: { message: 'Not Found' } }
    const text = result.body === undefined ? null : JSON.stringify(result.body)
    return new Response(text, { status: result.status })
  })
  return calls
}

export const TOKEN: Route = () => ({
  status: 201,
  body: { token: 'tok', expires_at: new Date(Date.now() + 3_600_000).toISOString() },
})
export const BRANCH =
  (sha: string): Route =>
  () => ({ status: 200, body: { object: { sha } } })
export const CLOSED_PULLS =
  'GET /repos/owner/site/pulls?state=closed&head=owner:content%2Fpannello&sort=updated&direction=desc&per_page=1'
export const CLOSED =
  (pulls: { merged_at: string | null; head: { sha: string } }[] = []): Route =>
  () => ({ status: 200, body: pulls })
export const FILE: Route = () => ({
  status: 200,
  body: { content: Buffer.from('title: Old\n').toString('base64'), sha: 'blob1' },
})

export function store() {
  const config = readGitHubConfig(ENV)
  if (!config) throw new Error('config expected')
  return createGitHubStore(config)
}

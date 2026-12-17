import { createVerify, generateKeyPairSync } from 'node:crypto'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { StaleShaError } from './content-store.ts'
import { createGitHubStore, readGitHubConfig } from './github.ts'

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const PEM = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()

const ENV = {
  PANEL_GITHUB_APP_ID: '123',
  PANEL_GITHUB_INSTALLATION_ID: '456',
  PANEL_GITHUB_PRIVATE_KEY: PEM.replaceAll('\n', '\\n'),
  PANEL_GITHUB_REPO: 'owner/site',
}

type Route = (body: unknown) => { status: number; body?: unknown }
interface Call {
  method: string
  path: string
  auth: string | null
  body: unknown
}

function fakeGitHub(routes: Record<string, Route>) {
  const calls: Call[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const path = url.replace('https://api.github.com', '')
    const method = init.method ?? 'GET'
    const body = init.body === undefined ? undefined : JSON.parse(String(init.body))
    calls.push({ method, path, auth: new Headers(init.headers).get('authorization'), body })
    const route = routes[`${method} ${path}`]
    const result = route ? route(body) : { status: 404, body: { message: 'Not Found' } }
    const text = result.body === undefined ? '' : JSON.stringify(result.body)
    return new Response(text, { status: result.status })
  })
  return calls
}

const TOKEN: Route = () => ({
  status: 201,
  body: { token: 'tok', expires_at: new Date(Date.now() + 3_600_000).toISOString() },
})
const BRANCH =
  (sha: string): Route =>
  () => ({ status: 200, body: { object: { sha } } })
const FILE: Route = () => ({
  status: 200,
  body: { content: Buffer.from('title: Old\n').toString('base64'), sha: 'blob1' },
})

function store() {
  const config = readGitHubConfig(ENV)
  if (!config) throw new Error('config expected')
  return createGitHubStore(config)
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('readGitHubConfig', () => {
  it('vuole App, installazione, repo e una chiave, in variabile o in un file', () => {
    expect(readGitHubConfig({})).toBeUndefined()
    expect(readGitHubConfig({ ...ENV, PANEL_GITHUB_REPO: undefined })).toBeUndefined()
    expect(readGitHubConfig(ENV)).toMatchObject({ privateKey: PEM, base: 'main', branch: 'content/pannello' })
    const keyPath = join(mkdtempSync(join(tmpdir(), 'pannello-')), 'key.pem')
    writeFileSync(keyPath, PEM)
    const fromFile = readGitHubConfig({
      ...ENV,
      PANEL_GITHUB_PRIVATE_KEY: undefined,
      PANEL_GITHUB_PRIVATE_KEY_PATH: keyPath,
      PANEL_BASE_BRANCH: 'trunk',
      PANEL_CONTENT_BRANCH: 'content/site',
    })
    expect(fromFile).toMatchObject({ privateKey: PEM, base: 'trunk', branch: 'content/site' })
  })
})

describe('token dell’installazione', () => {
  it('chiede il token con un JWT firmato dalla chiave dell’App e lo riusa finché vale', async () => {
    const calls = fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      'GET /repos/owner/site/git/ref/heads/content/pannello': BRANCH('c1'),
      'GET /repos/owner/site/contents/a.yml?ref=content%2Fpannello': FILE,
    })
    const github = store()
    expect(await github.read('a.yml')).toEqual({ text: 'title: Old\n', sha: 'blob1' })
    await github.read('a.yml')
    expect(calls.filter((call) => call.path.endsWith('/access_tokens'))).toHaveLength(1)
    const jwt = calls[0]?.auth?.replace('Bearer ', '') ?? ''
    const [header, payload, signature] = jwt.split('.')
    const valid = createVerify('RSA-SHA256')
      .update(`${header}.${payload}`)
      .verify(publicKey, signature ?? '', 'base64url')
    expect(valid).toBe(true)
    expect(JSON.parse(Buffer.from(payload ?? '', 'base64url').toString())).toMatchObject({ iss: '123' })
    expect(calls[1]?.auth).toBe('Bearer tok')
  })
})

describe('read e write', () => {
  it('legge dal ramo principale finché il ramo dei contenuti non esiste', async () => {
    const calls = fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      'GET /repos/owner/site/contents/a.yml?ref=main': FILE,
    })
    expect((await store().read('a.yml')).sha).toBe('blob1')
    expect(calls.at(-1)?.path).toBe('/repos/owner/site/contents/a.yml?ref=main')
  })

  it('crea il ramo dei contenuti dal principale e ci scrive con lo SHA letto', async () => {
    const calls = fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      'GET /repos/owner/site/git/ref/heads/main': BRANCH('m1'),
      'POST /repos/owner/site/git/refs': () => ({ status: 201, body: {} }),
      'PUT /repos/owner/site/contents/a.yml': () => ({ status: 200, body: { content: { sha: 'blob2' } } }),
    })
    expect(await store().write('a.yml', 'title: New\n', 'blob1', 'fix(content): a')).toEqual({
      text: 'title: New\n',
      sha: 'blob2',
    })
    expect(calls.find((call) => call.method === 'POST' && call.path.endsWith('/git/refs'))?.body).toEqual({
      ref: 'refs/heads/content/pannello',
      sha: 'm1',
    })
    expect(calls.at(-1)?.body).toMatchObject({ sha: 'blob1', branch: 'content/pannello', message: 'fix(content): a' })
  })

  it('una versione superata torna 409 e diventa StaleShaError; gli altri errori passano', async () => {
    let status = 409
    fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      'GET /repos/owner/site/git/ref/heads/content/pannello': BRANCH('c1'),
      'PUT /repos/owner/site/contents/a.yml': () => ({ status, body: { message: 'conflict' } }),
    })
    const github = store()
    await expect(github.write('a.yml', 'x', 'old', 'm')).rejects.toBeInstanceOf(StaleShaError)
    status = 422
    await expect(github.write('a.yml', 'x', 'old', 'm')).rejects.toThrow('GitHub 422')
  })

  it('si ferma se manca anche il ramo principale, o se GitHub non risponde sul ramo', async () => {
    fakeGitHub({ 'POST /app/installations/456/access_tokens': TOKEN })
    await expect(store().write('a.yml', 'x', 'old', 'm')).rejects.toThrow('base branch main not found')
    fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      'GET /repos/owner/site/git/ref/heads/content/pannello': () => ({ status: 500, body: { message: 'boom' } }),
    })
    await expect(store().read('a.yml')).rejects.toThrow('GitHub 500')
  })
})

describe('publish', () => {
  it('Pubblica apre la PR, o riusa quella aperta, e attiva l’unione automatica in squash', async () => {
    const pr = { number: 7, html_url: 'https://github.com/owner/site/pull/7', node_id: 'PR_7' }
    let open: unknown[] = []
    const calls = fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      'GET /repos/owner/site/pulls?state=open&head=owner:content%2Fpannello': () => ({ status: 200, body: open }),
      'POST /repos/owner/site/pulls': () => ({ status: 201, body: pr }),
      'POST /graphql': () => ({ status: 200, body: { data: {} } }),
    })
    const github = store()
    expect(await github.publish?.()).toEqual({ url: pr.html_url, number: 7 })
    expect(calls.find((call) => call.path === '/repos/owner/site/pulls')?.body).toMatchObject({
      head: 'content/pannello',
      base: 'main',
    })
    expect(calls.at(-1)?.body).toMatchObject({ variables: { id: 'PR_7' } })
    open = [pr]
    await github.publish?.()
    expect(calls.filter((call) => call.path === '/repos/owner/site/pulls')).toHaveLength(1)
  })

  it('Pubblica dice perché GitHub rifiuta l’unione automatica', async () => {
    fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      'GET /repos/owner/site/pulls?state=open&head=owner:content%2Fpannello': () => ({
        status: 200,
        body: [{ number: 7, html_url: 'u', node_id: 'PR_7' }],
      }),
      'POST /graphql': () => ({ status: 200, body: { errors: [{ message: 'Pull request is in clean status' }] } }),
    })
    await expect(store().publish?.()).rejects.toThrow('auto-merge refused: Pull request is in clean status')
  })
})

import { createVerify } from 'node:crypto'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  BRANCH,
  CLOSED,
  CLOSED_PULLS,
  ENV,
  FILE,
  fakeGitHub,
  PEM,
  publicKey,
  store,
  TOKEN,
} from '../test/fake-github.ts'
import { MissingFileError, StaleShaError } from './content-store.ts'
import { GitHubError, readGitHubConfig } from './github-client.ts'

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
      [CLOSED_PULLS]: CLOSED(),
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

  it('un 404 è un file che non c’è solo se il ramo c’è; il resto è un errore di GitHub', async () => {
    const token = { 'POST /app/installations/456/access_tokens': TOKEN }
    const content = 'GET /repos/owner/site/contents/a.yml?ref=main'
    fakeGitHub({ ...token, 'GET /repos/owner/site/git/ref/heads/main': BRANCH('m1') })
    await expect(store().read('a.yml')).rejects.toBeInstanceOf(MissingFileError)
    fakeGitHub(token)
    await expect(store().read('a.yml')).rejects.toMatchObject({ status: 404 })
    fakeGitHub({
      ...token,
      'GET /repos/owner/site/git/ref/heads/main': BRANCH('m1'),
      [content]: () => ({ status: 403 }),
    })
    await expect(store().read('a.yml')).rejects.toBeInstanceOf(GitHubError)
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
      [CLOSED_PULLS]: CLOSED(),
      'PUT /repos/owner/site/contents/a.yml': () => ({ status, body: { message: 'conflict' } }),
    })
    const github = store()
    await expect(github.write('a.yml', 'x', 'old', 'm')).rejects.toBeInstanceOf(StaleShaError)
    status = 422
    await expect(github.write('a.yml', 'x', 'old', 'm')).rejects.toThrow('GitHub 422')
  })
})

describe('il ramo dei contenuti dopo l’unione', () => {
  it('un ramo già unito con la sua PR conta come assente: si legge da main e si riparte da main', async () => {
    const merged = CLOSED([{ merged_at: '2026-12-19T10:00:00Z', head: { sha: 'c1' } }])
    const calls = fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      'GET /repos/owner/site/git/ref/heads/content/pannello': BRANCH('c1'),
      'GET /repos/owner/site/git/ref/heads/main': BRANCH('m2'),
      [CLOSED_PULLS]: merged,
      'GET /repos/owner/site/contents/a.yml?ref=main': FILE,
      'PATCH /repos/owner/site/git/refs/heads/content/pannello': () => ({ status: 200, body: {} }),
      'PUT /repos/owner/site/contents/a.yml': () => ({ status: 200, body: { content: { sha: 'blob2' } } }),
    })
    const github = store()
    expect((await github.read('a.yml')).sha).toBe('blob1')
    await github.write('a.yml', 'title: New\n', 'blob1', 'm')
    const reset = calls.findIndex((call) => call.method === 'PATCH')
    expect(calls[reset]?.body).toEqual({ sha: 'm2', force: true })
    expect(calls.findIndex((call) => call.method === 'PUT')).toBeGreaterThan(reset)
    expect(calls.some((call) => call.method === 'POST' && call.path.endsWith('/git/refs'))).toBe(false)
  })

  it('un ramo con commit dopo l’unione, o con la PR chiusa senza unirla, resta com’è', async () => {
    for (const pull of [
      { merged_at: '2026-12-19T10:00:00Z', head: { sha: 'c0' } },
      { merged_at: null, head: { sha: 'c1' } },
    ]) {
      const calls = fakeGitHub({
        'POST /app/installations/456/access_tokens': TOKEN,
        'GET /repos/owner/site/git/ref/heads/content/pannello': BRANCH('c1'),
        [CLOSED_PULLS]: CLOSED([pull]),
        'PUT /repos/owner/site/contents/a.yml': () => ({ status: 200, body: { content: { sha: 'blob2' } } }),
      })
      await store().write('a.yml', 'x', 'blob1', 'm')
      expect(calls.some((call) => call.method === 'PATCH' || call.path.endsWith('/git/refs'))).toBe(false)
    }
  })
})

describe('gli errori sul ramo', () => {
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

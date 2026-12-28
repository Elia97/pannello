import { afterEach, describe, expect, it, vi } from 'vitest'

import { BRANCH, CLOSED, CLOSED_PULLS, fakeGitHub, type Route, store, TOKEN } from '../test/fake-github.ts'
import { EntryExistsError, StaleShaError } from './content-store.ts'

afterEach(() => {
  vi.unstubAllGlobals()
})

const BASE = {
  'POST /app/installations/456/access_tokens': TOKEN,
  'GET /repos/owner/site/git/ref/heads/content/pannello': BRANCH('c1'),
  [CLOSED_PULLS]: CLOSED(),
}

const ok =
  (body: unknown = {}): Route =>
  () => ({ status: 200, body })

const COMMIT = {
  'GET /repos/owner/site/git/commits/c1': ok({ tree: { sha: 't1' } }),
  'POST /repos/owner/site/git/trees': () => ({ status: 201, body: { sha: 't2' } }),
  'POST /repos/owner/site/git/commits': () => ({ status: 201, body: { sha: 'c2' } }),
  'PATCH /repos/owner/site/git/refs/heads/content/pannello': ok(),
}

const contents = (path: string, ref = 'c1') => `GET /repos/owner/site/contents/${path}?ref=${ref}`

describe('list', () => {
  it('chiede con una query sola i file della cartella sul ramo dei contenuti, con testo e SHA', async () => {
    const entries = [
      { name: 'web.yml', type: 'blob', object: { oid: 'b2', text: 'title: Web\n' } },
      { name: 'en', type: 'tree', object: {} },
      { name: 'big.yml', type: 'blob', object: { oid: 'b3', text: null } },
      { name: 'app.yml', type: 'blob', object: { oid: 'b1', text: 'title: App\n' } },
    ]
    const calls = fakeGitHub({
      ...BASE,
      'POST /graphql': ok({ data: { repository: { object: { entries } } } }),
    })
    expect(await store().list('content/services')).toEqual([
      { name: 'app.yml', text: 'title: App\n', sha: 'b1' },
      { name: 'web.yml', text: 'title: Web\n', sha: 'b2' },
    ])
    expect(calls.at(-1)?.body).toMatchObject({
      variables: { owner: 'owner', name: 'site', expression: 'content/pannello:content/services' },
    })
  })

  it('una cartella che non c’è è vuota, e un errore di GraphQL si ferma', async () => {
    let body: unknown = { data: { repository: { object: null } } }
    fakeGitHub({ 'POST /app/installations/456/access_tokens': TOKEN, 'POST /graphql': () => ({ status: 200, body }) })
    expect(await store().list('content/services')).toEqual([])
    body = { errors: [{ message: 'bad' }] }
    await expect(store().list('content/services')).rejects.toThrow('listing content/services failed: bad')
  })
})

describe('commit', () => {
  it('scrive tutti i file in un commit solo sul ramo dei contenuti', async () => {
    const calls = fakeGitHub({ ...BASE, ...COMMIT })
    const files = [
      { path: 'content/services/seo.yml', text: 'title: SEO\n' },
      { path: 'content/services/en/seo.yml', text: 'title: SEO\n' },
    ]
    await store().commit(files, 'fix(content): seo')
    const posted = (suffix: string) => calls.find((call) => call.method !== 'GET' && call.path.endsWith(suffix))?.body
    expect(posted('/git/trees')).toEqual({
      base_tree: 't1',
      tree: files.map(({ path, text }) => ({ path, mode: '100644', type: 'blob', content: text })),
    })
    expect(posted('/git/commits')).toEqual({ message: 'fix(content): seo', tree: 't2', parents: ['c1'] })
    expect(posted('/refs/heads/content/pannello')).toEqual({ sha: 'c2', force: false })
  })

  it('se un file c’è già non scrive niente', async () => {
    const calls = fakeGitHub({ ...BASE, ...COMMIT, [contents('content/services/en/web.yml')]: ok({ sha: 'b9' }) })
    const files = [
      { path: 'content/services/web.yml', text: 'x' },
      { path: 'content/services/en/web.yml', text: 'x' },
    ]
    await expect(store().commit(files, 'm')).rejects.toBeInstanceOf(EntryExistsError)
    expect(calls.some((call) => call.method === 'POST' && call.path.includes('/git/'))).toBe(false)
  })
})

describe('commit, file cambiati e nuovi', () => {
  it('scrive file cambiati e nuovi in un commit solo, ciascuno sulla versione letta', async () => {
    const calls = fakeGitHub({ ...BASE, ...COMMIT, [contents('content/services/web.yml')]: ok({ sha: 'b1' }) })
    const files = [
      { path: 'content/services/web.yml', text: 'title: Siti\n', baseSha: 'b1' },
      { path: 'content/services/seo.yml', text: 'title: SEO\n' },
    ]
    await store().commit(files, 'fix(content): due')
    const trees = calls.filter((call) => call.path.endsWith('/git/trees'))
    expect(trees.map((call) => call.body)).toEqual([
      { base_tree: 't1', tree: files.map(({ path, text }) => ({ path, mode: '100644', type: 'blob', content: text })) },
    ])
  })

  it('se una versione è superata, o il file non c’è più, non scrive niente', async () => {
    for (const current of [ok({ sha: 'b2' }), () => ({ status: 404, body: { message: 'Not Found' } })]) {
      const calls = fakeGitHub({ ...BASE, ...COMMIT, [contents('content/services/web.yml')]: current })
      const files = [
        { path: 'content/services/seo.yml', text: 'x' },
        { path: 'content/services/web.yml', text: 'x', baseSha: 'b1' },
      ]
      await expect(store().commit(files, 'm')).rejects.toBeInstanceOf(StaleShaError)
      expect(calls.some((call) => call.method === 'POST' && call.path.includes('/git/'))).toBe(false)
    }
  })

  it('se il ramo è andato avanti nel frattempo è una versione superata; gli altri errori passano', async () => {
    let status = 422
    fakeGitHub({
      ...BASE,
      ...COMMIT,
      'PATCH /repos/owner/site/git/refs/heads/content/pannello': () => ({ status, body: { message: 'not ff' } }),
    })
    const files = [{ path: 'content/services/seo.yml', text: 'x' }]
    await expect(store().commit(files, 'm')).rejects.toBeInstanceOf(StaleShaError)
    status = 500
    await expect(store().commit(files, 'm')).rejects.toThrow('GitHub 500')
  })

  it('si ferma se GitHub non risponde sui file o il ramo sparisce', async () => {
    fakeGitHub({ ...BASE, [contents('a.yml')]: () => ({ status: 500, body: { message: 'boom' } }) })
    await expect(store().commit([{ path: 'a.yml', text: 'x' }], 'm')).rejects.toThrow('GitHub 500')
    fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      'GET /repos/owner/site/git/ref/heads/main': BRANCH('m1'),
      'POST /repos/owner/site/git/refs': () => ({ status: 201, body: {} }),
    })
    await expect(store().commit([{ path: 'a.yml', text: 'x' }], 'm')).rejects.toThrow(
      'content branch content/pannello not found',
    )
  })
})

describe('remove', () => {
  const removal = {
    path: 'content/services/web.yml',
    baseSha: 'b1',
    others: ['content/services/en/web.yml', 'content/services/de/web.yml'],
  }

  it('toglie il file letto e quelli delle altre lingue che ci sono, in un commit solo', async () => {
    const calls = fakeGitHub({
      ...BASE,
      ...COMMIT,
      [contents('content/services/web.yml')]: ok({ sha: 'b1' }),
      [contents('content/services/en/web.yml')]: ok({ sha: 'b2' }),
    })
    await store().remove(removal, 'fix(content): web')
    const tree = calls.find((call) => call.path.endsWith('/git/trees'))?.body as { tree: unknown[] }
    expect(tree.tree).toEqual([
      { path: 'content/services/web.yml', mode: '100644', type: 'blob', sha: null },
      { path: 'content/services/en/web.yml', mode: '100644', type: 'blob', sha: null },
    ])
  })

  it('su una versione diversa da quella letta, o su un file che non c’è più, non toglie niente', async () => {
    for (const current of [ok({ sha: 'b0' }), () => ({ status: 404, body: { message: 'Not Found' } })]) {
      const calls = fakeGitHub({ ...BASE, ...COMMIT, [contents('content/services/web.yml')]: current })
      await expect(store().remove(removal, 'm')).rejects.toBeInstanceOf(StaleShaError)
      expect(calls.some((call) => call.path.endsWith('/git/trees'))).toBe(false)
    }
  })
})

import { afterEach, describe, expect, it, vi } from 'vitest'

import { BRANCH, CLOSED, CLOSED_PULLS, fakeGitHub, type Route, store, TOKEN } from '../test/fake-github.ts'
import { ContentConflictError, NothingToPublishError, UnprotectedBaseError } from './content-store.ts'

afterEach(() => {
  vi.unstubAllGlobals()
})

const HEAD = 'GET /repos/owner/site/git/ref/heads/content/pannello'
const MERGES = 'POST /repos/owner/site/merges'
const OPEN = 'GET /repos/owner/site/pulls?state=open&head=owner:content%2Fpannello'

const RULES: Route = () => ({
  status: 200,
  body: [
    { type: 'pull_request', parameters: {} },
    { type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'ci' }] } },
  ],
})

describe('publish', () => {
  it('Pubblica unisce main nel ramo, apre la PR, o riusa quella aperta, e attiva l’unione automatica', async () => {
    const pr = { number: 7, html_url: 'https://github.com/owner/site/pull/7', node_id: 'PR_7' }
    let open: unknown[] = []
    let merge = 201
    const calls = fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      'GET /repos/owner/site/rules/branches/main': RULES,
      [HEAD]: BRANCH('c1'),
      [CLOSED_PULLS]: CLOSED(),
      [MERGES]: () => ({ status: merge }),
      [OPEN]: () => ({ status: 200, body: open }),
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
    const merged = calls.findIndex((call) => call.path === '/repos/owner/site/merges')
    expect(calls[merged]?.body).toMatchObject({ base: 'content/pannello', head: 'main' })
    expect(merged).toBeLessThan(calls.findIndex((call) => call.path === '/repos/owner/site/pulls'))
    open = [pr]
    merge = 204
    await github.publish?.()
    expect(calls.filter((call) => call.path === '/repos/owner/site/pulls')).toHaveLength(1)
  })

  it('Pubblica dice perché GitHub rifiuta l’unione automatica', async () => {
    fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      'GET /repos/owner/site/rules/branches/main': RULES,
      [HEAD]: BRANCH('c1'),
      [CLOSED_PULLS]: CLOSED(),
      [MERGES]: () => ({ status: 204 }),
      [OPEN]: () => ({
        status: 200,
        body: [{ number: 7, html_url: 'u', node_id: 'PR_7' }],
      }),
      'POST /graphql': () => ({ status: 200, body: { errors: [{ message: 'Pull request is in clean status' }] } }),
    })
    await expect(store().publish?.()).rejects.toThrow('auto-merge refused: Pull request is in clean status')
  })
})

describe('publish, quando si ferma', () => {
  it('Pubblica rifiuta se il ramo principale non chiede il controllo ci, senza aprire la PR', async () => {
    let rules: unknown[] = []
    const calls = fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      'GET /repos/owner/site/rules/branches/main': () => ({ status: 200, body: rules }),
    })
    const github = store()
    await expect(github.publish?.()).rejects.toBeInstanceOf(UnprotectedBaseError)
    rules = [
      { type: 'deletion' },
      { type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'lint' }] } },
    ]
    await expect(github.publish?.()).rejects.toBeInstanceOf(UnprotectedBaseError)
    expect(calls.some((call) => call.path.includes('/pulls'))).toBe(false)
  })

  it('su un conflitto con main Pubblica si ferma senza aprire la PR; gli altri errori passano', async () => {
    let status = 409
    const calls = fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      'GET /repos/owner/site/rules/branches/main': RULES,
      [HEAD]: BRANCH('c1'),
      [CLOSED_PULLS]: CLOSED(),
      [MERGES]: () => ({ status, body: { message: 'Merge conflict' } }),
    })
    await expect(store().publish?.()).rejects.toBeInstanceOf(ContentConflictError)
    status = 403
    await expect(store().publish?.()).rejects.toThrow('GitHub 403')
    expect(calls.some((call) => call.path.startsWith('/repos/owner/site/pulls?state=open'))).toBe(false)
  })

  it('senza il ramo, o con il ramo già unito, non c’è niente da pubblicare', async () => {
    fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      'GET /repos/owner/site/rules/branches/main': RULES,
    })
    await expect(store().publish?.()).rejects.toBeInstanceOf(NothingToPublishError)
    const calls = fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      'GET /repos/owner/site/rules/branches/main': RULES,
      [HEAD]: BRANCH('c1'),
      [CLOSED_PULLS]: CLOSED([{ merged_at: '2026-12-19T10:00:00Z', head: { sha: 'c1' } }]),
    })
    await expect(store().publish?.()).rejects.toBeInstanceOf(NothingToPublishError)
    expect(calls.some((call) => call.path.endsWith('/merges'))).toBe(false)
  })
})

describe('preview', () => {
  const DEPLOYMENTS = 'GET /repos/owner/site/deployments?sha=c1&per_page=1'
  const STATUSES = 'GET /repos/owner/site/deployments/9/statuses?per_page=1'

  function previewOf(deployments: unknown[], statuses: unknown[] = []) {
    fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      [HEAD]: BRANCH('c1'),
      [CLOSED_PULLS]: CLOSED(),
      [DEPLOYMENTS]: () => ({ status: 200, body: deployments }),
      [STATUSES]: () => ({ status: 200, body: statuses }),
    })
    return store().preview?.()
  }

  it('senza il ramo dei contenuti non c’è anteprima', async () => {
    fakeGitHub({ 'POST /app/installations/456/access_tokens': TOKEN })
    expect(await store().preview?.()).toBeUndefined()
  })

  it('con il ramo già unito non c’è anteprima', async () => {
    fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      [HEAD]: BRANCH('c1'),
      [CLOSED_PULLS]: CLOSED([{ merged_at: '2026-12-19T10:00:00Z', head: { sha: 'c1' } }]),
    })
    expect(await store().preview?.()).toBeUndefined()
  })

  it('legge lo stato del deploy di Vercel sul commit di testa del ramo', async () => {
    expect(await previewOf([])).toEqual({ state: 'pending' })
    const ready = [{ state: 'success', environment_url: 'https://site-abc.vercel.app' }]
    expect(await previewOf([{ id: 9 }], ready)).toEqual({ state: 'ready', url: 'https://site-abc.vercel.app' })
  })
})

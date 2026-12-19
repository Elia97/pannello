import { afterEach, describe, expect, it, vi } from 'vitest'

import { BRANCH, fakeGitHub, type Route, store, TOKEN } from '../test/fake-github.ts'
import { UnprotectedBaseError } from './content-store.ts'

afterEach(() => {
  vi.unstubAllGlobals()
})

const RULES: Route = () => ({
  status: 200,
  body: [
    { type: 'pull_request', parameters: {} },
    { type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'ci' }] } },
  ],
})

describe('publish', () => {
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

  it('Pubblica apre la PR, o riusa quella aperta, e attiva l’unione automatica in squash', async () => {
    const pr = { number: 7, html_url: 'https://github.com/owner/site/pull/7', node_id: 'PR_7' }
    let open: unknown[] = []
    const calls = fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      'GET /repos/owner/site/rules/branches/main': RULES,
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
      'GET /repos/owner/site/rules/branches/main': RULES,
      'GET /repos/owner/site/pulls?state=open&head=owner:content%2Fpannello': () => ({
        status: 200,
        body: [{ number: 7, html_url: 'u', node_id: 'PR_7' }],
      }),
      'POST /graphql': () => ({ status: 200, body: { errors: [{ message: 'Pull request is in clean status' }] } }),
    })
    await expect(store().publish?.()).rejects.toThrow('auto-merge refused: Pull request is in clean status')
  })
})

describe('preview', () => {
  const HEAD = 'GET /repos/owner/site/git/ref/heads/content/pannello'
  const DEPLOYMENTS = 'GET /repos/owner/site/deployments?sha=c1&per_page=1'
  const STATUSES = 'GET /repos/owner/site/deployments/9/statuses?per_page=1'

  function previewOf(deployments: unknown[], statuses: unknown[] = []) {
    fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      [HEAD]: BRANCH('c1'),
      [DEPLOYMENTS]: () => ({ status: 200, body: deployments }),
      [STATUSES]: () => ({ status: 200, body: statuses }),
    })
    return store().preview?.()
  }

  it('senza il ramo dei contenuti non c’è anteprima', async () => {
    fakeGitHub({ 'POST /app/installations/456/access_tokens': TOKEN })
    expect(await store().preview?.()).toBeUndefined()
  })

  it('legge lo stato del deploy di Vercel sul commit di testa del ramo', async () => {
    expect(await previewOf([])).toEqual({ state: 'pending' })
    const ready = [{ state: 'success', environment_url: 'https://site-abc.vercel.app' }]
    expect(await previewOf([{ id: 9 }], ready)).toEqual({ state: 'ready', url: 'https://site-abc.vercel.app' })
  })
})

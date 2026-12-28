import { afterEach, describe, expect, it, vi } from 'vitest'

import { BRANCH, CLOSED, CLOSED_PULLS, FILE, fakeGitHub, store, TOKEN } from '../test/fake-github.ts'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('il ramo da cui si legge', () => {
  it('si sceglie una volta sola, e si dice se ha modifiche non pubblicate', async () => {
    const token = { 'POST /app/installations/456/access_tokens': TOKEN }
    const head = '/repos/owner/site/git/ref/heads/content/pannello'
    const calls = fakeGitHub({
      ...token,
      [`GET ${head}`]: BRANCH('c1'),
      [CLOSED_PULLS]: CLOSED(),
      'GET /repos/owner/site/contents/a.yml?ref=content%2Fpannello': FILE,
    })
    const github = store()
    expect(await github.unpublished?.()).toBe(true)
    await Promise.all([github.read('a.yml'), github.read('a.yml')])
    expect(calls.filter((call) => call.path === head)).toHaveLength(1)
    fakeGitHub(token)
    expect(await store().unpublished?.()).toBe(false)
  })

  it('dopo una scrittura si sceglie di nuovo', async () => {
    fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      'GET /repos/owner/site/git/ref/heads/main': BRANCH('m1'),
      'POST /repos/owner/site/git/refs': () => ({ status: 201, body: {} }),
      'PUT /repos/owner/site/contents/a.yml': () => ({ status: 200, body: { content: { sha: 'blob2' } } }),
    })
    const github = store()
    expect(await github.unpublished?.()).toBe(false)
    await github.write('a.yml', 'title: New\n', 'blob1', 'm')
    fakeGitHub({
      'POST /app/installations/456/access_tokens': TOKEN,
      'GET /repos/owner/site/git/ref/heads/content/pannello': BRANCH('c1'),
      [CLOSED_PULLS]: CLOSED(),
    })
    expect(await github.unpublished?.()).toBe(true)
  })
})

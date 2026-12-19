import { createSign } from 'node:crypto'
import { readFileSync } from 'node:fs'

import { type ContentStore, type Preview, StaleShaError, UnprotectedBaseError } from './content-store.ts'
import { type BranchRule, type DeploymentStatus, previewFrom, requiresCi } from './github-state.ts'
import { messages } from './messages.ts'

const API = 'https://api.github.com'

export interface GitHubConfig {
  appId: string
  installationId: string
  privateKey: string
  repo: string
  base: string
  branch: string
}

export function readGitHubConfig(env: Record<string, string | undefined>): GitHubConfig | undefined {
  const {
    PANEL_GITHUB_APP_ID: appId,
    PANEL_GITHUB_INSTALLATION_ID: installationId,
    PANEL_GITHUB_PRIVATE_KEY: inlineKey,
    PANEL_GITHUB_PRIVATE_KEY_PATH: keyPath,
    PANEL_GITHUB_REPO: repo,
    PANEL_BASE_BRANCH: base = 'main',
    PANEL_CONTENT_BRANCH: branch = 'content/pannello',
  } = env
  if (!(appId && installationId && repo && (inlineKey || keyPath))) return undefined
  const privateKey = inlineKey ? inlineKey.replaceAll('\\n', '\n') : readFileSync(keyPath as string, 'utf8')
  return { appId, installationId, privateKey, repo, base, branch }
}

function base64url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url')
}

// Un JWT di GitHub App vale al massimo 10 minuti; iat un minuto indietro copre lo scarto
// d'orologio (docs.github.com, «Generating a JSON Web Token for a GitHub App»).
function appJwt(appId: string, privateKey: string, now = Math.floor(Date.now() / 1000)): string {
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const payload = base64url(JSON.stringify({ iat: now - 60, exp: now + 540, iss: appId }))
  const signature = createSign('RSA-SHA256').update(`${header}.${payload}`).sign(privateKey)
  return `${header}.${payload}.${base64url(signature)}`
}

class GitHubError extends Error {
  readonly status: number

  constructor(status: number, body: string) {
    super(`GitHub ${status}: ${body.slice(0, 300)}`)
    this.status = status
  }
}

interface PullRequest {
  number: number
  html_url: string
  node_id: string
}

const AUTO_MERGE =
  'mutation($id: ID!) { enablePullRequestAutoMerge(input: { pullRequestId: $id, mergeMethod: SQUASH }) { clientMutationId } }'

class GitHubContentStore implements ContentStore {
  readonly mode = 'github'
  private token: { value: string; expiresAt: number } | undefined

  private readonly config: GitHubConfig

  constructor(config: GitHubConfig) {
    this.config = config
  }

  private async call<T>(method: string, path: string, body?: unknown, auth?: string): Promise<T> {
    const response = await fetch(`${API}${path}`, {
      method,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${auth ?? (await this.installationToken())}`,
        'x-github-api-version': '2022-11-28',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    const text = await response.text()
    if (!response.ok) throw new GitHubError(response.status, text)
    return (text ? JSON.parse(text) : undefined) as T
  }

  private async installationToken(): Promise<string> {
    if (this.token && this.token.expiresAt - Date.now() > 60_000) return this.token.value
    const jwt = appJwt(this.config.appId, this.config.privateKey)
    const path = `/app/installations/${this.config.installationId}/access_tokens`
    const result = await this.call<{ token: string; expires_at: string }>('POST', path, undefined, jwt)
    this.token = { value: result.token, expiresAt: Date.parse(result.expires_at) }
    return this.token.value
  }

  private async branchSha(branch: string): Promise<string | undefined> {
    try {
      const ref = await this.call<{ object: { sha: string } }>(
        'GET',
        `/repos/${this.config.repo}/git/ref/heads/${branch}`,
      )
      return ref.object.sha
    } catch (error) {
      if (error instanceof GitHubError && error.status === 404) return undefined
      throw error
    }
  }

  private async ensureBranch(): Promise<void> {
    if (await this.branchSha(this.config.branch)) return
    const sha = await this.branchSha(this.config.base)
    if (!sha) throw new Error(`panel: base branch ${this.config.base} not found`)
    await this.call('POST', `/repos/${this.config.repo}/git/refs`, { ref: `refs/heads/${this.config.branch}`, sha })
  }

  async read(path: string) {
    const ref = (await this.branchSha(this.config.branch)) ? this.config.branch : this.config.base
    const url = `/repos/${this.config.repo}/contents/${path}?ref=${encodeURIComponent(ref)}`
    const file = await this.call<{ content: string; sha: string }>('GET', url)
    return { text: Buffer.from(file.content, 'base64').toString('utf8'), sha: file.sha }
  }

  async write(path: string, text: string, baseSha: string, message: string) {
    await this.ensureBranch()
    const body = {
      message,
      content: Buffer.from(text, 'utf8').toString('base64'),
      sha: baseSha,
      branch: this.config.branch,
    }
    try {
      const result = await this.call<{ content: { sha: string } }>(
        'PUT',
        `/repos/${this.config.repo}/contents/${path}`,
        body,
      )
      return { text, sha: result.content.sha }
    } catch (error) {
      if (error instanceof GitHubError && error.status === 409) throw new StaleShaError(path)
      throw error
    }
  }

  private async openPullRequest(): Promise<PullRequest> {
    const { repo, branch, base } = this.config
    const head = `${repo.split('/')[0]}:${encodeURIComponent(branch)}`
    const open = await this.call<PullRequest[]>('GET', `/repos/${repo}/pulls?state=open&head=${head}`)
    if (open[0]) return open[0]
    return this.call<PullRequest>('POST', `/repos/${repo}/pulls`, {
      title: messages.pullTitle,
      head: branch,
      base,
      body: messages.pullBody,
    })
  }

  async publish() {
    const { repo, base } = this.config
    const rules = await this.call<BranchRule[]>('GET', `/repos/${repo}/rules/branches/${base}`)
    if (!requiresCi(rules)) throw new UnprotectedBaseError(base)
    const pr = await this.openPullRequest()
    const result = await this.call<{ errors?: { message: string }[] }>('POST', '/graphql', {
      query: AUTO_MERGE,
      variables: { id: pr.node_id },
    })
    if (result.errors?.length) throw new Error(`panel: auto-merge refused: ${result.errors[0]?.message}`)
    return { url: pr.html_url, number: pr.number }
  }

  async preview(): Promise<Preview | undefined> {
    const head = await this.branchSha(this.config.branch)
    if (!head) return undefined
    const { repo } = this.config
    const [deployment] = await this.call<{ id: number }[]>('GET', `/repos/${repo}/deployments?sha=${head}&per_page=1`)
    if (!deployment) return { state: 'pending' }
    const [status] = await this.call<DeploymentStatus[]>(
      'GET',
      `/repos/${repo}/deployments/${deployment.id}/statuses?per_page=1`,
    )
    return previewFrom(status)
  }
}

export function createGitHubStore(config: GitHubConfig): ContentStore {
  return new GitHubContentStore(config)
}

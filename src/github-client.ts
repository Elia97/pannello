import { createSign } from 'node:crypto'
import { readFileSync } from 'node:fs'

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

export class GitHubError extends Error {
  readonly status: number

  constructor(status: number, body: string) {
    super(`GitHub ${status}: ${body.slice(0, 300)}`)
    this.status = status
  }
}

export class GitHubClient {
  private token: { value: string; expiresAt: number } | undefined

  private readonly config: GitHubConfig

  constructor(config: GitHubConfig) {
    this.config = config
  }

  async call<T>(method: string, path: string, body?: unknown, auth?: string): Promise<T> {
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
}

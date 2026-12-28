import { GitHubClient, type GitHubConfig, GitHubError } from './github-client.ts'

interface ClosedPullRequest {
  merged_at: string | null
  head: { sha: string }
}

interface ContentHead {
  sha: string
  merged: boolean
}

export class ContentBranch {
  readonly config: GitHubConfig
  private readonly client: GitHubClient
  private ref: Promise<string> | undefined

  constructor(config: GitHubConfig) {
    this.config = config
    this.client = new GitHubClient(config)
  }

  call<T>(method: string, path: string, body?: unknown): Promise<T> {
    return this.client.call<T>(method, path, body)
  }

  async branchSha(branch: string): Promise<string | undefined> {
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

  headFilter(): string {
    const { repo, branch } = this.config
    return `${repo.split('/')[0]}:${encodeURIComponent(branch)}`
  }

  async contentHead(): Promise<ContentHead | undefined> {
    const sha = await this.branchSha(this.config.branch)
    if (!sha) return undefined
    const query = `state=closed&head=${this.headFilter()}&sort=updated&direction=desc&per_page=1`
    const [last] = await this.call<ClosedPullRequest[]>('GET', `/repos/${this.config.repo}/pulls?${query}`)
    return { sha, merged: Boolean(last?.merged_at) && last?.head.sha === sha }
  }

  async ensureBranch(): Promise<void> {
    this.ref = undefined
    const { repo, base, branch } = this.config
    const head = await this.contentHead()
    if (head && !head.merged) return
    const sha = await this.branchSha(base)
    if (!sha) throw new Error(`panel: base branch ${base} not found`)
    if (head) await this.call('PATCH', `/repos/${repo}/git/refs/heads/${branch}`, { sha, force: true })
    else await this.call('POST', `/repos/${repo}/git/refs`, { ref: `refs/heads/${branch}`, sha })
  }

  readRef(): Promise<string> {
    this.ref ??= this.chooseRef()
    return this.ref
  }

  private async chooseRef(): Promise<string> {
    const head = await this.contentHead()
    return head && !head.merged ? this.config.branch : this.config.base
  }

  async fileSha(path: string, ref: string): Promise<string | undefined> {
    try {
      const url = `/repos/${this.config.repo}/contents/${path}?ref=${encodeURIComponent(ref)}`
      return (await this.call<{ sha: string }>('GET', url)).sha
    } catch (error) {
      if (error instanceof GitHubError && error.status === 404) return undefined
      throw error
    }
  }
}

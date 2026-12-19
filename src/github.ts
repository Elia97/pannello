import {
  ContentConflictError,
  type ContentStore,
  NothingToPublishError,
  type Preview,
  StaleShaError,
  UnprotectedBaseError,
} from './content-store.ts'
import { GitHubClient, type GitHubConfig, GitHubError } from './github-client.ts'
import { type BranchRule, type DeploymentStatus, previewFrom, requiresCi } from './github-state.ts'
import { messages } from './messages.ts'

interface PullRequest {
  number: number
  html_url: string
  node_id: string
}

interface ClosedPullRequest {
  merged_at: string | null
  head: { sha: string }
}

interface ContentHead {
  sha: string
  merged: boolean
}

const AUTO_MERGE =
  'mutation($id: ID!) { enablePullRequestAutoMerge(input: { pullRequestId: $id, mergeMethod: SQUASH }) { clientMutationId } }'

class GitHubContentStore implements ContentStore {
  readonly mode = 'github'
  private readonly config: GitHubConfig
  private readonly client: GitHubClient

  constructor(config: GitHubConfig) {
    this.config = config
    this.client = new GitHubClient(config)
  }

  private call<T>(method: string, path: string, body?: unknown): Promise<T> {
    return this.client.call<T>(method, path, body)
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

  private headFilter(): string {
    const { repo, branch } = this.config
    return `${repo.split('/')[0]}:${encodeURIComponent(branch)}`
  }

  private async contentHead(): Promise<ContentHead | undefined> {
    const sha = await this.branchSha(this.config.branch)
    if (!sha) return undefined
    const query = `state=closed&head=${this.headFilter()}&sort=updated&direction=desc&per_page=1`
    const [last] = await this.call<ClosedPullRequest[]>('GET', `/repos/${this.config.repo}/pulls?${query}`)
    return { sha, merged: Boolean(last?.merged_at) && last?.head.sha === sha }
  }

  private async ensureBranch(): Promise<void> {
    const { repo, base, branch } = this.config
    const head = await this.contentHead()
    if (head && !head.merged) return
    const sha = await this.branchSha(base)
    if (!sha) throw new Error(`panel: base branch ${base} not found`)
    if (head) await this.call('PATCH', `/repos/${repo}/git/refs/heads/${branch}`, { sha, force: true })
    else await this.call('POST', `/repos/${repo}/git/refs`, { ref: `refs/heads/${branch}`, sha })
  }

  async read(path: string) {
    const head = await this.contentHead()
    const ref = head && !head.merged ? this.config.branch : this.config.base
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

  private async mergeBase(): Promise<void> {
    const { repo, base, branch } = this.config
    try {
      await this.call('POST', `/repos/${repo}/merges`, {
        base: branch,
        head: base,
        commit_message: messages.mergeBase(base),
      })
    } catch (error) {
      if (error instanceof GitHubError && error.status === 409) throw new ContentConflictError(branch)
      throw error
    }
  }

  private async openPullRequest(): Promise<PullRequest> {
    const { repo, branch, base } = this.config
    const open = await this.call<PullRequest[]>('GET', `/repos/${repo}/pulls?state=open&head=${this.headFilter()}`)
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
    const head = await this.contentHead()
    if (!head || head.merged) throw new NothingToPublishError(this.config.branch)
    await this.mergeBase()
    const pr = await this.openPullRequest()
    const result = await this.call<{ errors?: { message: string }[] }>('POST', '/graphql', {
      query: AUTO_MERGE,
      variables: { id: pr.node_id },
    })
    if (result.errors?.length) throw new Error(`panel: auto-merge refused: ${result.errors[0]?.message}`)
    return { url: pr.html_url, number: pr.number }
  }

  async preview(): Promise<Preview | undefined> {
    const head = await this.contentHead()
    if (!head || head.merged) return undefined
    const { repo } = this.config
    const [deployment] = await this.call<{ id: number }[]>(
      'GET',
      `/repos/${repo}/deployments?sha=${head.sha}&per_page=1`,
    )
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

import {
  ContentConflictError,
  type ContentStore,
  type FileChange,
  MissingFileError,
  NothingToPublishError,
  type Preview,
  type Removal,
  StaleShaError,
  UnprotectedBaseError,
} from './content-store.ts'
import { ContentBranch } from './github-branch.ts'
import { type GitHubConfig, GitHubError } from './github-client.ts'
import { commitFiles, listFiles, removeFiles } from './github-entries.ts'
import { type BranchRule, type DeploymentStatus, previewFrom, requiresCi } from './github-state.ts'
import { messages } from './messages.ts'

interface PullRequest {
  number: number
  html_url: string
  node_id: string
}

const AUTO_MERGE =
  'mutation($id: ID!) { enablePullRequestAutoMerge(input: { pullRequestId: $id, mergeMethod: SQUASH }) { clientMutationId } }'

class GitHubContentStore implements ContentStore {
  readonly mode = 'github'
  private readonly config: GitHubConfig
  private readonly branch: ContentBranch

  constructor(config: GitHubConfig) {
    this.config = config
    this.branch = new ContentBranch(config)
  }

  private call<T>(method: string, path: string, body?: unknown): Promise<T> {
    return this.branch.call<T>(method, path, body)
  }

  async read(path: string) {
    const ref = await this.branch.readRef()
    const url = `/repos/${this.config.repo}/contents/${path}?ref=${encodeURIComponent(ref)}`
    try {
      const file = await this.call<{ content: string; sha: string }>('GET', url)
      return { text: Buffer.from(file.content, 'base64').toString('utf8'), sha: file.sha }
    } catch (error) {
      // GitHub risponde 404 anche per un ramo che non c'è e per un repository che l'App non vede.
      const missing = error instanceof GitHubError && error.status === 404 && (await this.branch.branchSha(ref))
      throw missing ? new MissingFileError(path) : error
    }
  }

  async write(path: string, text: string, baseSha: string, message: string) {
    await this.branch.ensureBranch()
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

  async unpublished() {
    return (await this.branch.readRef()) === this.config.branch
  }

  list(folder: string) {
    return listFiles(this.branch, folder)
  }

  commit(files: FileChange[], message: string) {
    return commitFiles(this.branch, files, message)
  }

  remove(removal: Removal, message: string) {
    return removeFiles(this.branch, removal, message)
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
    const head = this.branch.headFilter()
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
    const head = await this.branch.contentHead()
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
    const head = await this.branch.contentHead()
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

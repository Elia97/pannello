import { EntryExistsError, type ListedFile, type NewFile, type Removal, StaleShaError } from './content-store.ts'
import type { ContentBranch } from './github-branch.ts'
import { GitHubError } from './github-client.ts'

interface TreeEntry {
  name: string
  type: string
  object: { oid?: string; text?: string | null } | null
}

interface ListResult {
  data?: { repository: { object: { entries?: TreeEntry[] } | null } | null }
  errors?: { message: string }[]
}

type TreeChange = { path: string; mode: '100644'; type: 'blob' } & ({ content: string } | { sha: null })

const LIST =
  'query($owner: String!, $name: String!, $expression: String!) { repository(owner: $owner, name: $name) { object(expression: $expression) { ... on Tree { entries { name type object { ... on Blob { oid text } } } } } } }'

async function branchHead(branch: ContentBranch): Promise<string> {
  await branch.ensureBranch()
  const sha = await branch.branchSha(branch.config.branch)
  if (!sha) throw new Error(`panel: content branch ${branch.config.branch} not found`)
  return sha
}

async function commitTree(branch: ContentBranch, head: string, tree: TreeChange[], message: string): Promise<void> {
  const { repo, branch: name } = branch.config
  const parent = await branch.call<{ tree: { sha: string } }>('GET', `/repos/${repo}/git/commits/${head}`)
  const created = await branch.call<{ sha: string }>('POST', `/repos/${repo}/git/trees`, {
    base_tree: parent.tree.sha,
    tree,
  })
  const commit = await branch.call<{ sha: string }>('POST', `/repos/${repo}/git/commits`, {
    message,
    tree: created.sha,
    parents: [head],
  })
  try {
    await branch.call('PATCH', `/repos/${repo}/git/refs/heads/${name}`, { sha: commit.sha, force: false })
  } catch (error) {
    if (error instanceof GitHubError && error.status === 422) throw new StaleShaError(name)
    throw error
  }
}

export async function listFiles(branch: ContentBranch, folder: string): Promise<ListedFile[]> {
  const [owner, name] = branch.config.repo.split('/')
  const expression = `${await branch.readRef()}:${folder}`
  const result = await branch.call<ListResult>('POST', '/graphql', {
    query: LIST,
    variables: { owner, name, expression },
  })
  if (result.errors?.length) throw new Error(`panel: listing ${folder} failed: ${result.errors[0]?.message}`)
  const entries = result.data?.repository?.object?.entries ?? []
  return entries
    .filter((entry) => entry.type === 'blob' && typeof entry.object?.text === 'string')
    .map((entry) => ({ name: entry.name, text: entry.object?.text as string, sha: entry.object?.oid as string }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

export async function createFiles(branch: ContentBranch, files: NewFile[], message: string): Promise<void> {
  const head = await branchHead(branch)
  for (const { path } of files) if (await branch.fileSha(path, head)) throw new EntryExistsError(path)
  const tree = files.map(({ path, text }): TreeChange => ({ path, mode: '100644', type: 'blob', content: text }))
  await commitTree(branch, head, tree, message)
}

export async function removeFiles(
  branch: ContentBranch,
  { path, baseSha, others }: Removal,
  message: string,
): Promise<void> {
  const head = await branchHead(branch)
  if ((await branch.fileSha(path, head)) !== baseSha) throw new StaleShaError(path)
  const present = [path]
  for (const other of others) if (await branch.fileSha(other, head)) present.push(other)
  const tree = present.map((file): TreeChange => ({ path: file, mode: '100644', type: 'blob', sha: null }))
  await commitTree(branch, head, tree, message)
}

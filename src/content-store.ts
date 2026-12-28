import { createHash } from 'node:crypto'
import { access, mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

export interface StoredFile {
  text: string
  sha: string
}

export interface ListedFile extends StoredFile {
  name: string
}

export interface NewFile {
  path: string
  text: string
}

export interface Removal {
  path: string
  baseSha: string
  others: string[]
}

export interface PublishResult {
  url: string
  number: number
}

export interface Preview {
  state: 'pending' | 'ready' | 'failed'
  url?: string
}

export interface ContentStore {
  mode: 'local' | 'github'
  read(path: string): Promise<StoredFile>
  write(path: string, text: string, baseSha: string, message: string): Promise<StoredFile>
  list(folder: string): Promise<ListedFile[]>
  unpublished?(): Promise<boolean>
  create(files: NewFile[], message: string): Promise<void>
  remove(removal: Removal, message: string): Promise<void>
  publish?(): Promise<PublishResult>
  preview?(): Promise<Preview | undefined>
}

export class MissingFileError extends Error {}

export class StaleShaError extends Error {}

export class UnprotectedBaseError extends Error {}

export class ContentConflictError extends Error {}

export class NothingToPublishError extends Error {}

export class EntryExistsError extends Error {}

export function gitBlobSha(text: string): string {
  const bytes = Buffer.from(text, 'utf8')
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')
}

export const localStore: ContentStore = {
  mode: 'local',
  async read(path) {
    const text = await readFile(path, 'utf8').catch(ignoreMissing(undefined))
    if (text === undefined) throw new MissingFileError(path)
    return { text, sha: gitBlobSha(text) }
  },
  async write(path, text, baseSha) {
    const current = await readFile(path, 'utf8')
    if (gitBlobSha(current) !== baseSha) throw new StaleShaError(path)
    await writeFile(path, text, 'utf8')
    return { text, sha: gitBlobSha(text) }
  },
  async list(folder) {
    const entries = await readdir(folder, { withFileTypes: true }).catch(ignoreMissing([]))
    const files = entries.filter((entry) => entry.isFile()).map((entry) => entry.name)
    return Promise.all(
      files.sort().map(async (name) => {
        const text = await readFile(`${folder}/${name}`, 'utf8')
        return { name, text, sha: gitBlobSha(text) }
      }),
    )
  },
  async create(files) {
    for (const { path } of files) if (await exists(path)) throw new EntryExistsError(path)
    for (const { path, text } of files) {
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, text, { encoding: 'utf8', flag: 'wx' })
    }
  },
  async remove({ path, baseSha, others }) {
    const current = await readFile(path, 'utf8').catch(ignoreMissing(undefined))
    if (current === undefined || gitBlobSha(current) !== baseSha) throw new StaleShaError(path)
    for (const file of [path, ...others]) await unlink(file).catch(ignoreMissing(undefined))
  },
}

function ignoreMissing<T>(fallback: T) {
  return (error: NodeJS.ErrnoException): T => {
    if (error.code === 'ENOENT') return fallback
    throw error
  }
}

async function exists(path: string): Promise<boolean> {
  return access(path).then(() => true, ignoreMissing(false))
}

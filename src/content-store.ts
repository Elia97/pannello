import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'

export interface StoredFile {
  text: string
  sha: string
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
  publish?(): Promise<PublishResult>
  preview?(): Promise<Preview | undefined>
}

export class StaleShaError extends Error {}

export class UnprotectedBaseError extends Error {}

export class ContentConflictError extends Error {}

export class NothingToPublishError extends Error {}

export function gitBlobSha(text: string): string {
  const bytes = Buffer.from(text, 'utf8')
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')
}

export const localStore: ContentStore = {
  mode: 'local',
  async read(path) {
    const text = await readFile(path, 'utf8')
    return { text, sha: gitBlobSha(text) }
  },
  async write(path, text, baseSha) {
    const current = await readFile(path, 'utf8')
    if (gitBlobSha(current) !== baseSha) throw new StaleShaError(path)
    await writeFile(path, text, 'utf8')
    return { text, sha: gitBlobSha(text) }
  },
}

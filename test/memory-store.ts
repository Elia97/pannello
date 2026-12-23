import {
  type ContentStore,
  EntryExistsError,
  gitBlobSha,
  MissingFileError,
  StaleShaError,
} from '../src/content-store.ts'

export function memoryFiles(initial: Record<string, string> = {}) {
  const files = new Map(Object.entries(initial))
  const commits: string[] = []
  const store: ContentStore = {
    mode: 'local',
    async read(path) {
      const text = files.get(path)
      if (text === undefined) throw new MissingFileError(path)
      return { text, sha: gitBlobSha(text) }
    },
    async write(path, text, baseSha, message) {
      const current = files.get(path)
      if (current === undefined || gitBlobSha(current) !== baseSha) throw new StaleShaError(path)
      files.set(path, text)
      commits.push(message)
      return { text, sha: gitBlobSha(text) }
    },
    async list(folder) {
      return [...files]
        .filter(([path]) => path.startsWith(`${folder}/`) && !path.slice(folder.length + 1).includes('/'))
        .map(([path, text]) => ({ name: path.slice(folder.length + 1), text, sha: gitBlobSha(text) }))
    },
    async create(created, message) {
      for (const { path } of created) if (files.has(path)) throw new EntryExistsError(path)
      for (const { path, text } of created) files.set(path, text)
      commits.push(message)
    },
    async remove({ path, baseSha, others }, message) {
      const current = files.get(path)
      if (current === undefined || gitBlobSha(current) !== baseSha) throw new StaleShaError(path)
      for (const file of [path, ...others]) files.delete(file)
      commits.push(message)
    },
  }
  return { files, commits, store }
}

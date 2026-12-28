import {
  type ContentStore,
  gitBlobSha,
  MissingFileError,
  requireVersions,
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
    async commit(changes, message) {
      const shaOf = (text: string | undefined) => (text === undefined ? undefined : gitBlobSha(text))
      requireVersions(
        changes,
        changes.map(({ path }) => shaOf(files.get(path))),
      )
      for (const { path, text } of changes) files.set(path, text)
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

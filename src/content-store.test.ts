import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { gitBlobSha, localStore, StaleShaError } from './content-store.ts'

describe('gitBlobSha', () => {
  it('coincide con lo SHA del blob di git, quello che la Contents API di GitHub confronta', () => {
    expect(gitBlobSha(readFileSync('test/fixtures/hero.yml', 'utf8'))).toBe('2401ab7a0e8fa683092e1ddad479e38fb00426a9')
  })
})

describe('localStore', () => {
  const file = () => {
    const path = join(mkdtempSync(join(tmpdir(), 'pannello-')), 'section.yml')
    writeFileSync(path, 'title: Old\n')
    return path
  }

  it('legge il file con il suo SHA e lo riscrive se la versione è quella letta', async () => {
    const path = file()
    const current = await localStore.read(path)
    expect(current).toEqual({ text: 'title: Old\n', sha: gitBlobSha('title: Old\n') })
    const saved = await localStore.write(path, 'title: New\n', current.sha, 'unused')
    expect(saved.sha).toBe(gitBlobSha('title: New\n'))
    expect(readFileSync(path, 'utf8')).toBe('title: New\n')
  })

  it('rifiuta la scrittura su una versione superata', async () => {
    const path = file()
    await expect(localStore.write(path, 'title: New\n', 'stale', 'unused')).rejects.toBeInstanceOf(StaleShaError)
    expect(readFileSync(path, 'utf8')).toBe('title: Old\n')
  })
})

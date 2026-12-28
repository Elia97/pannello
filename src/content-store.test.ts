import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { EntryExistsError, gitBlobSha, localStore, MissingFileError, StaleShaError } from './content-store.ts'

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

  it('un file che non c’è si distingue da un altro errore', async () => {
    const path = file()
    await expect(localStore.read(`${path}.missing`)).rejects.toBeInstanceOf(MissingFileError)
    await expect(localStore.read(join(path, 'inside.yml'))).rejects.toMatchObject({ code: 'ENOTDIR' })
  })

  it('rifiuta la scrittura su una versione superata', async () => {
    const path = file()
    await expect(localStore.write(path, 'title: New\n', 'stale', 'unused')).rejects.toBeInstanceOf(StaleShaError)
    expect(readFileSync(path, 'utf8')).toBe('title: Old\n')
  })
})

const folder = () => {
  const root = mkdtempSync(join(tmpdir(), 'pannello-'))
  mkdirSync(join(root, 'en'))
  writeFileSync(join(root, 'web.yml'), 'title: Web\n')
  writeFileSync(join(root, 'app.yml'), 'title: App\n')
  writeFileSync(join(root, 'en', 'web.yml'), 'title: Web EN\n')
  return root
}

describe('localStore e le voci', () => {
  it('elenca i file della cartella in ordine, senza le sottocartelle, e una cartella che manca è vuota', async () => {
    const root = folder()
    expect(await localStore.list(root)).toEqual([
      { name: 'app.yml', text: 'title: App\n', sha: gitBlobSha('title: App\n') },
      { name: 'web.yml', text: 'title: Web\n', sha: gitBlobSha('title: Web\n') },
    ])
    expect(await localStore.list(join(root, 'missing'))).toEqual([])
    await expect(localStore.list(join(root, 'web.yml'))).rejects.toMatchObject({ code: 'ENOTDIR' })
  })

  it('crea tutti i file, con le cartelle che mancano, o nessuno se uno esiste già', async () => {
    const root = folder()
    const created = [
      { path: join(root, 'seo.yml'), text: 'title: SEO\n' },
      { path: join(root, 'de', 'seo.yml'), text: 'title: SEO\n' },
    ]
    await localStore.commit(created, 'unused')
    expect(readFileSync(join(root, 'de', 'seo.yml'), 'utf8')).toBe('title: SEO\n')
    const clash = [
      { path: join(root, 'fr', 'web.yml'), text: 'x' },
      { path: join(root, 'web.yml'), text: 'x' },
    ]
    await expect(localStore.commit(clash, 'unused')).rejects.toBeInstanceOf(EntryExistsError)
    expect(existsSync(join(root, 'fr', 'web.yml'))).toBe(false)
  })
})

describe('localStore, più file insieme', () => {
  it('scrive insieme file cambiati e nuovi, o nessuno se una versione è superata o un file non c’è più', async () => {
    const root = folder()
    const [web, app, seo] = ['web.yml', 'app.yml', 'seo.yml'].map((name) => join(root, name)) as [
      string,
      string,
      string,
    ]
    const changed = { path: web, text: 'title: Siti\n', baseSha: gitBlobSha('title: Web\n') }
    const added = { path: seo, text: 'title: SEO\n' }
    for (const path of [app, join(root, 'gone.yml')]) {
      const refused = localStore.commit([changed, added, { path, text: 'x', baseSha: 'old' }], 'unused')
      await expect(refused).rejects.toBeInstanceOf(StaleShaError)
      expect(readFileSync(web, 'utf8')).toBe('title: Web\n')
      expect(existsSync(seo)).toBe(false)
    }
    await localStore.commit([changed, added], 'unused')
    expect(readFileSync(web, 'utf8')).toBe('title: Siti\n')
    expect(readFileSync(seo, 'utf8')).toBe('title: SEO\n')
  })
})

describe('localStore, una voce da togliere', () => {
  it('toglie la voce in tutte le lingue solo se la versione è quella letta', async () => {
    const root = folder()
    const removal = { path: join(root, 'web.yml'), baseSha: 'stale', others: [join(root, 'en', 'web.yml')] }
    await expect(localStore.remove(removal, 'unused')).rejects.toBeInstanceOf(StaleShaError)
    expect(existsSync(join(root, 'web.yml'))).toBe(true)
    const others = [join(root, 'en', 'web.yml'), join(root, 'de', 'web.yml')]
    await localStore.remove({ path: join(root, 'web.yml'), baseSha: gitBlobSha('title: Web\n'), others }, 'unused')
    expect(existsSync(join(root, 'web.yml'))).toBe(false)
    expect(existsSync(join(root, 'en', 'web.yml'))).toBe(false)
    const gone = { path: join(root, 'web.yml'), baseSha: gitBlobSha('title: Web\n'), others: [] }
    await expect(localStore.remove(gone, 'unused')).rejects.toBeInstanceOf(StaleShaError)
  })
})

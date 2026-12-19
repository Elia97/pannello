import { describe, expect, it } from 'vitest'

import { createEntry, readEntry, rewriteEntry } from './entry-document.ts'

const POST = '---\ntitle: Hello # the title\npubDate: 2026-01-01\ndraft: true\n---\n\nFirst paragraph.\n'

describe('readEntry', () => {
  it('legge un YAML come valori, senza corpo', () => {
    expect(readEntry('title: Web\n', 'yaml')).toEqual({ values: { title: 'Web' }, body: '' })
    expect(readEntry('', 'yaml')).toEqual({ values: {}, body: '' })
  })

  it('separa il frontmatter dal corpo di un Markdown, con la data come testo', () => {
    expect(readEntry(POST, 'markdown')).toEqual({
      values: { title: 'Hello', pubDate: '2026-01-01', draft: true },
      body: 'First paragraph.\n',
    })
    expect(readEntry('---\r\ntitle: Win\r\n---\r\nBody\r\n', 'markdown')).toEqual({
      values: { title: 'Win' },
      body: 'Body\r\n',
    })
    expect(readEntry('---\n---\nOnly body\n', 'markdown')).toEqual({ values: {}, body: 'Only body\n' })
    expect(readEntry('No frontmatter\n', 'markdown')).toEqual({ values: {}, body: 'No frontmatter\n' })
  })
})

describe('rewriteEntry', () => {
  const values = { title: 'Hello', pubDate: '2026-01-01', draft: true }

  it('lascia identico un Markdown senza modifiche', () => {
    expect(rewriteEntry(POST, 'markdown', { values, body: 'First paragraph.\n' })).toBe(POST)
  })

  it('cambia un valore del frontmatter tenendo il commento, e il corpo', () => {
    expect(rewriteEntry(POST, 'markdown', { values: { ...values, title: 'Hi' }, body: 'Changed.' })).toBe(
      '---\ntitle: Hi # the title\npubDate: 2026-01-01\ndraft: true\n---\n\nChanged.\n',
    )
    expect(rewriteEntry(POST, 'markdown', { values: { ...values, draft: false }, body: '' })).toBe(
      '---\ntitle: Hello # the title\npubDate: 2026-01-01\ndraft: false\n---\n',
    )
  })

  it('scrive il frontmatter dove mancava', () => {
    expect(rewriteEntry('Just a body\n', 'markdown', { values: { title: 'New' }, body: 'Just a body\n' })).toBe(
      '---\ntitle: New\n---\n\nJust a body\n',
    )
  })

  it('riscrive un YAML come una sezione', () => {
    expect(rewriteEntry('title: Web # kept\n', 'yaml', { values: { title: 'Mobile' }, body: '' })).toBe(
      'title: Mobile # kept\n',
    )
  })
})

describe('createEntry', () => {
  it('scrive il YAML, o il Markdown con il frontmatter e il corpo', () => {
    expect(createEntry('yaml', { values: { title: 'Web' }, body: '' })).toBe('title: Web\n')
    expect(createEntry('markdown', { values: { title: 'Hello', draft: false }, body: 'Body' })).toBe(
      '---\ntitle: Hello\ndraft: false\n---\n\nBody\n',
    )
  })
})

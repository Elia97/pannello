import type { ContentSource } from '../src/content-list.ts'
import { collections, languages, pages } from './fixtures/sections.ts'
import { memoryFiles } from './memory-store.ts'

export const HERO = 'section: hero\ntitle: Titolo # kept\n'
export const POST = '---\ntitle: Ciao\npubDate: 2026-12-28\n---\n\nUn *testo*.\n'
export const FILES = {
  'test/fixtures/hero.yml': HERO,
  'test/fixtures/en/hero.yml': 'section: hero\ntitle: Title\n',
  'content/services/web.yml': 'title: Siti web\n',
  'content/services/seo.yml': 'title: SEO\n',
  'content/posts/hello.md': POST,
}
export const hero = { page: 'homepage', section: 'hero' }

export function contentSource(files: Record<string, string> = FILES): ContentSource {
  return { store: memoryFiles(files).store, pages, collections, languages }
}

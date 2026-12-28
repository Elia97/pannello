import { parse, stringify } from 'yaml'

import type { EntryFormat } from './collections.ts'
import { rewriteYaml, UnreadableContentError } from './yaml-document.ts'

type Values = Parameters<typeof rewriteYaml>[1]

export interface EntryContent {
  values: Record<string, unknown>
  body: string
}

interface Split {
  frontmatter: string
  body: string
}

const FRONTMATTER = /^---\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/

function splitMarkdown(source: string): Split {
  const match = FRONTMATTER.exec(source)
  if (!match) return { frontmatter: '', body: source }
  return { frontmatter: match[1] ?? '', body: source.slice(match[0].length) }
}

function bodyText(body: string): string {
  return body.replace(/^\r?\n/, '')
}

function parseYaml(yaml: string): unknown {
  try {
    return parse(yaml)
  } catch (cause) {
    throw new UnreadableContentError('panel: a content file must hold valid YAML', { cause })
  }
}

function readRecord(yaml: string): Record<string, unknown> {
  const value = parseYaml(yaml)
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

export function readEntry(source: string, format: EntryFormat): EntryContent {
  if (format === 'yaml') return { values: readRecord(source), body: '' }
  const { frontmatter, body } = splitMarkdown(source)
  return { values: readRecord(frontmatter), body: bodyText(body) }
}

export function readableEntry(source: string, format: EntryFormat): EntryContent | undefined {
  try {
    return readEntry(source, format)
  } catch {
    return undefined
  }
}

function withNewline(text: string): string {
  return text === '' || text.endsWith('\n') ? text : `${text}\n`
}

function markdown(frontmatter: string, body: string): string {
  return `---\n${withNewline(frontmatter)}---\n${body === '' ? '' : `\n${withNewline(body)}`}`
}

export function rewriteEntry(source: string, format: EntryFormat, next: EntryContent): string {
  if (format === 'yaml') return rewriteYaml(source, next.values as Values)
  const current = splitMarkdown(source)
  const frontmatter =
    current.frontmatter.trim() === '' ? stringify(next.values) : rewriteYaml(current.frontmatter, next.values as Values)
  if (frontmatter === current.frontmatter && bodyText(current.body) === next.body) return source
  return markdown(frontmatter, next.body)
}

export function createEntry(format: EntryFormat, content: EntryContent): string {
  if (format === 'yaml') return stringify(content.values)
  return markdown(stringify(content.values), content.body)
}

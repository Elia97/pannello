import { Document, Pair, type Scalar, YAMLMap } from 'yaml'

export type PlacedScalar = Scalar & { range: [number, number, number] }

export function hasText(node: Scalar): node is PlacedScalar {
  return node.range !== undefined && node.range !== null && node.range[0] < node.range[1]
}

function renderInline(node: Scalar): string | undefined {
  const bare = node.clone()
  delete bare.comment
  const rendered = new Document(bare).toString().replace(/\n$/, '')
  return rendered.includes('\n') ? undefined : rendered
}

export interface Splice {
  start: number
  end: number
  text: string
}

export function inlineSplice(node: PlacedScalar): Splice | undefined {
  const text = renderInline(node)
  return text === undefined ? undefined : { start: node.range[0], end: node.range[1], text }
}

export function renderPair(pair: Pair): string {
  const key = (pair.key as Scalar).clone()
  delete key.commentBefore
  delete key.spaceBefore
  const map = new YAMLMap()
  map.items.push(new Pair(key, pair.value))
  return new Document(map).toString().replace(/\n$/, '')
}

export function pairRange(pair: Pair): [number, number] | undefined {
  const start = (pair.key as Scalar | null)?.range?.[0]
  const end = (pair.value as Scalar | null)?.range?.[1]
  return start === undefined || end === undefined ? undefined : [start, end]
}

export function applySplices(source: string, splices: (Splice | undefined)[]): string | undefined {
  if (splices.some((splice) => splice === undefined)) return undefined
  let out = source
  for (const { start, end, text } of (splices as Splice[]).sort((a, b) => b.start - a.start)) {
    out = out.slice(0, start) + text + out.slice(end)
  }
  return out
}

export function removeLines(pair: Pair, source: string): Splice | undefined {
  const range = pairRange(pair)
  if (!range) return undefined
  const [start, end] = range
  const last = start + source.slice(start, end).trimEnd().length
  const newline = source.indexOf('\n', last)
  return { start, end: newline === -1 ? source.length : newline + 1, text: '' }
}

export function appendPairs(pairs: Pair[], source: string): Splice[] {
  if (pairs.length === 0) return []
  const separator = source === '' || source.endsWith('\n') ? '' : '\n'
  const text = pairs.map((pair) => `${renderPair(pair)}\n`).join('')
  return [{ start: source.length, end: source.length, text: separator + text }]
}

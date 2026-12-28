import { type Document, isMap, isScalar, isSeq, type Pair, parseDocument, type YAMLMap, type YAMLSeq } from 'yaml'

import { matchItems } from './match-items.ts'
import {
  appendPairs,
  applySplices,
  hasText,
  inlineSplice,
  type PlacedScalar,
  pairRange,
  removeLines,
  renderPair,
} from './yaml-splices.ts'

export class UnreadableContentError extends Error {}

type Plain = string | number | boolean | null | Plain[] | { [key: string]: Plain }

function isRecord(value: unknown): value is Record<string, Plain> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

interface Sync {
  doc: Document
  changed: boolean
  structural: boolean
  edits: PlacedScalar[]
}

const INLINE_TYPES = new Set(['PLAIN', 'QUOTE_SINGLE', 'QUOTE_DOUBLE'])

function syncValue(state: Sync, node: unknown, next: Plain): unknown {
  if (isScalar(node) && !isRecord(next) && !Array.isArray(next)) {
    if (node.value !== next) {
      node.value = next
      state.changed = true
      if (hasText(node) && INLINE_TYPES.has(node.type ?? '')) state.edits.push(node)
      else state.structural = true
    }
    return node
  }
  if (isMap(node) && isRecord(next)) {
    syncMap(state, node, next)
    return node
  }
  if (isSeq(node) && Array.isArray(next)) {
    syncSeq(state, node, next)
    return node
  }
  state.changed = true
  state.structural = true
  return state.doc.createNode(next)
}

function keyOf(pair: Pair): string {
  return isScalar(pair.key) ? String(pair.key.value) : String(pair.key)
}

function syncMap(state: Sync, map: YAMLMap, next: Record<string, Plain>): void {
  for (const pair of [...map.items]) {
    const key = keyOf(pair)
    if (!(key in next)) {
      map.delete(key)
      state.changed = true
      state.structural = true
    }
  }
  for (const [key, value] of Object.entries(next)) {
    const current = map.get(key, true)
    if (current === undefined) {
      map.set(key, state.doc.createNode(value))
      state.changed = true
      state.structural = true
      continue
    }
    const synced = syncValue(state, current, value)
    if (synced !== current) map.set(key, synced)
  }
}

function sameValue(node: unknown, value: Plain): boolean {
  const plain = isScalar(node) || isMap(node) || isSeq(node) ? node.toJSON() : node
  return JSON.stringify(plain) === JSON.stringify(value)
}

function likeness(node: unknown, value: Plain): number {
  if (!(isMap(node) && isRecord(value))) return 0
  return Object.entries(value).filter(([key, inner]) => sameValue(node.get(key, true), inner)).length
}

function syncSeq(state: Sync, seq: YAMLSeq, next: Plain[]): void {
  const items = matchItems(seq.items, next, sameValue, likeness).map(({ item: node }, index) => {
    const value = next[index] as Plain
    if (node === undefined) {
      state.structural = true
      return state.doc.createNode(value)
    }
    return syncValue(state, node, value)
  })
  if (items.length !== seq.items.length || items.some((node, index) => node !== seq.items[index])) {
    state.changed = true
    state.structural = true
  }
  seq.items = items
}

// `doc.toString()` toglie gli spazi prima di un commento in coda e manda a capo a 80 colonne gli
// scalari piegati (yaml 2.9.1).
function rewriteTopLevel(state: Sync, map: YAMLMap, next: Record<string, Plain>, source: string): string | undefined {
  const ranges = new Map(map.items.map((pair) => [pair, pairRange(pair)]))
  const removed = map.items.filter((pair) => !(keyOf(pair) in next))
  const known = new Set(map.items.map(keyOf))
  const added = Object.entries(next)
    .filter(([key]) => !known.has(key))
    .map(([key, value]) => state.doc.createPair(key, value))
  const reshaped: Pair[] = []
  map.items = map.items.filter((pair) => !removed.includes(pair))
  for (const pair of map.items) {
    const before = state.structural
    state.structural = false
    const synced = syncValue(state, pair.value, next[keyOf(pair)] as Plain)
    if (synced !== pair.value) pair.value = synced
    if (state.structural) reshaped.push(pair)
    state.structural ||= before
  }
  if (!state.changed && removed.length === 0 && added.length === 0) return source
  const blocks = reshaped.map((pair) => {
    const range = ranges.get(pair)
    if (!range) return undefined
    const slice = source.slice(range[0], range[1])
    const trailing = slice.slice(slice.trimEnd().length)
    return { start: range[0], end: range[1], text: renderPair(pair) + trailing }
  })
  const inside = ({ range }: Sync['edits'][number]) =>
    blocks.some((block) => block !== undefined && range[0] >= block.start && range[1] <= block.end)
  map.items.push(...added)
  return applySplices(source, [
    ...blocks,
    ...state.edits.filter((node) => !inside(node)).map(inlineSplice),
    ...removed.map((pair) => removeLines(pair, source)),
    ...appendPairs(added, source),
  ])
}

function holds(text: string, doc: Document): boolean {
  const written = parseDocument(text)
  return written.errors.length === 0 && JSON.stringify(written.toJSON()) === JSON.stringify(doc.toJSON())
}

export function rewriteYaml(source: string, next: Record<string, Plain>): string {
  const doc = parseDocument(source)
  if (!isMap(doc.contents)) throw new UnreadableContentError('panel: a content file must hold a YAML mapping')
  const state: Sync = { doc, changed: false, structural: false, edits: [] }
  const text = rewriteTopLevel(state, doc.contents, next, source)
  return text === source || (text !== undefined && holds(text, doc)) ? text : doc.toString()
}

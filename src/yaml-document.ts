import { Document, isMap, isScalar, isSeq, Pair, parseDocument, type Scalar, YAMLMap, type YAMLSeq } from 'yaml'

type Plain = string | number | boolean | null | Plain[] | { [key: string]: Plain }

function isRecord(value: unknown): value is Record<string, Plain> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

interface Sync {
  doc: Document
  changed: boolean
  structural: boolean
  edits: (Scalar & { range: [number, number, number] })[]
}

const INLINE_TYPES = new Set(['PLAIN', 'QUOTE_SINGLE', 'QUOTE_DOUBLE'])

function hasText(node: Scalar): node is Scalar & { range: [number, number, number] } {
  return node.range !== undefined && node.range !== null && node.range[0] < node.range[1]
}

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
      if (Array.isArray(value) && value.length === 0) continue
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

function syncSeq(state: Sync, seq: YAMLSeq, next: Plain[]): void {
  const unused = [...seq.items]
  const matched = next.map((value) => {
    const index = unused.findIndex((node) => sameValue(node, value))
    return index === -1 ? undefined : unused.splice(index, 1)[0]
  })
  const items = next.map((value, index) => {
    const node = matched[index] ?? unused.shift()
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

function renderInline(node: Scalar): string | undefined {
  const bare = node.clone()
  delete bare.comment
  const rendered = new Document(bare).toString().replace(/\n$/, '')
  return rendered.includes('\n') ? undefined : rendered
}

interface Splice {
  start: number
  end: number
  text: string
}

function inlineSplice(node: Scalar & { range: [number, number, number] }): Splice | undefined {
  const text = renderInline(node)
  return text === undefined ? undefined : { start: node.range[0], end: node.range[1], text }
}

function renderPair(pair: Pair): string {
  const key = (pair.key as Scalar).clone()
  delete key.commentBefore
  delete key.spaceBefore
  const map = new YAMLMap()
  map.items.push(new Pair(key, pair.value))
  return new Document(map).toString().replace(/\n$/, '')
}

function pairRange(pair: Pair): [number, number] | undefined {
  const start = (pair.key as Scalar | null)?.range?.[0]
  const end = (pair.value as Scalar | null)?.range?.[1]
  return start === undefined || end === undefined ? undefined : [start, end]
}

function applySplices(source: string, splices: (Splice | undefined)[]): string | undefined {
  if (splices.some((splice) => splice === undefined)) return undefined
  let out = source
  for (const { start, end, text } of (splices as Splice[]).sort((a, b) => b.start - a.start)) {
    out = out.slice(0, start) + text + out.slice(end)
  }
  return out
}

function hasSameKeys(map: YAMLMap, next: Record<string, Plain>): boolean {
  const keys = map.items.map(keyOf)
  const kept = Object.entries(next).filter(([key, value]) => keys.includes(key) || !isEmptyList(value))
  return keys.every((key) => key in next) && kept.length === keys.length
}

function isEmptyList(value: Plain): boolean {
  return Array.isArray(value) && value.length === 0
}

// `doc.toString()` toglie gli spazi prima di un commento in coda e manda a capo a 80 colonne gli
// scalari piegati (yaml 2.9.1): si rende soltanto la chiave di primo livello che ha una forma nuova.
function rewriteTopLevel(state: Sync, map: YAMLMap, next: Record<string, Plain>, source: string): string | undefined {
  const ranges = new Map(map.items.map((pair) => [pair, pairRange(pair)]))
  const reshaped: Pair[] = []
  for (const pair of map.items) {
    const before = state.structural
    state.structural = false
    const synced = syncValue(state, pair.value, next[keyOf(pair)] as Plain)
    if (synced !== pair.value) pair.value = synced
    if (state.structural) reshaped.push(pair)
    state.structural ||= before
  }
  if (!state.changed) return source
  const blocks = reshaped.map((pair) => {
    const range = ranges.get(pair)
    if (!range) return undefined
    const slice = source.slice(range[0], range[1])
    const trailing = slice.slice(slice.trimEnd().length)
    return { start: range[0], end: range[1], text: renderPair(pair) + trailing }
  })
  const inside = ({ range }: Sync['edits'][number]) =>
    blocks.some((block) => block !== undefined && range[0] >= block.start && range[1] <= block.end)
  return applySplices(source, [...blocks, ...state.edits.filter((node) => !inside(node)).map(inlineSplice)])
}

export function rewriteYaml(source: string, next: Record<string, Plain>): string {
  const doc = parseDocument(source)
  if (!isMap(doc.contents)) throw new Error('panel: a content file must hold a YAML mapping')
  const state: Sync = { doc, changed: false, structural: false, edits: [] }
  if (hasSameKeys(doc.contents, next)) return rewriteTopLevel(state, doc.contents, next, source) ?? doc.toString()
  syncMap(state, doc.contents, next)
  return doc.toString()
}

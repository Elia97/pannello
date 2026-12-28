import { type ContentStore, EntryExistsError, type FileChange, gitBlobSha, StaleShaError } from './content-store.ts'
import { findFile, type NewEntry, newEntryFiles } from './entries.ts'
import { type EntryContent, readEntry } from './entry-document.ts'
import type { ReferenceSource } from './references.ts'
import {
  type EditTarget,
  hasErrors,
  type RevisedContent,
  type Rewritten,
  rewriteContent,
  type SaveSource,
} from './save.ts'
import type { FieldErrors } from './validation.ts'
import { UnreadableContentError } from './yaml-document.ts'

interface ContentDraft extends RevisedContent {
  errors: FieldErrors
}

interface ContentEdit {
  target: EditTarget
  baseSha: string
  revise(written: EntryContent): ContentDraft
}

interface ContentCreation {
  entry: NewEntry
  content: ContentDraft
}

export type ContentChange = ContentEdit | ContentCreation

export type ProblemReason = 'invalid' | 'unreadable' | 'stale' | 'missing' | 'exists' | 'repeated'

export interface ContentProblem {
  index: number
  reason: ProblemReason
  errors: FieldErrors
}

export class ContentProblemsError extends Error {
  readonly problems: ContentProblem[]

  constructor(problems: ContentProblem[]) {
    super(problems.map(({ index, reason }) => `${index}: ${reason}`).join(', '))
    this.problems = problems
  }
}

export interface SavedContent {
  changed: boolean
  files: { path: string; sha: string }[]
}

interface Prepared {
  reason?: ProblemReason
  errors: FieldErrors
  changed: boolean
  files: FileChange[]
}

function sharedLists({ store, ...rest }: SaveSource): ReferenceSource {
  const lists = new Map<string, ReturnType<ContentStore['list']>>()
  const list = (folder: string) => {
    const listed = lists.get(folder) ?? store.list(folder)
    lists.set(folder, listed)
    return listed
  }
  return { ...rest, store: { list } }
}

async function reviseContent(
  source: ReferenceSource,
  { target, revise }: ContentEdit,
  current: string,
): Promise<Rewritten | undefined> {
  try {
    const { errors: revised, ...content } = revise(readEntry(current, target.format))
    const { errors: invalid, text } = await rewriteContent(source, target, current, content)
    return { errors: { ...invalid, ...revised }, text }
  } catch (error) {
    if (error instanceof UnreadableContentError) return undefined
    throw error
  }
}

async function prepareEdit(store: ContentStore, source: ReferenceSource, edit: ContentEdit): Promise<Prepared> {
  const { target, baseSha } = edit
  const current = await findFile(store, target.file)
  const unchanged = { path: target.file, text: current?.text ?? '', baseSha }
  if (!current) return { reason: 'missing', errors: {}, changed: false, files: [unchanged] }
  const revised = await reviseContent(source, edit, current.text)
  if (!revised) return { reason: 'unreadable', errors: {}, changed: false, files: [unchanged] }
  const { errors, text } = revised
  const files = [{ ...unchanged, text }]
  if (current.sha !== baseSha) return { reason: 'stale', errors, changed: false, files }
  return { ...(hasErrors(errors) && { reason: 'invalid' }), errors, changed: text !== current.text, files }
}

async function prepareCreation(
  store: ContentStore,
  source: ReferenceSource,
  { entry, content }: ContentCreation,
): Promise<Prepared> {
  const { files, errors: invalid } = await newEntryFiles(source, entry, content)
  const errors = { ...invalid, ...content.errors }
  const present = await Promise.all(files.map(({ path }) => findFile(store, path)))
  if (present.some((file) => file !== undefined)) return { reason: 'exists', errors, changed: false, files }
  return { ...(hasErrors(errors) && { reason: 'invalid' }), errors, changed: true, files }
}

function problemsOf(prepared: Prepared[]): ContentProblem[] {
  const seen = new Set<string>()
  return prepared.flatMap(({ reason, errors, files }, index) => {
    const repeated = files.some(({ path }) => seen.has(path))
    for (const { path } of files) seen.add(path)
    const found = reason ?? (repeated ? 'repeated' : undefined)
    return found === undefined ? [] : [{ index, reason: found, errors }]
  })
}

// Se il ramo va avanti durante il commit, commitTree (github-entries.ts) mette nell'errore il ramo e non un file.
function racedProblems(prepared: Prepared[], path: string, reason: ProblemReason): ContentProblem[] {
  const all = prepared.map(({ files }, index) => ({ index, reason, errors: {}, files }))
  const own = all.filter(({ files }) => files.some((file) => file.path === path))
  return (own.length > 0 ? own : all).map(({ files: _, ...problem }) => problem)
}

async function commitPrepared(store: ContentStore, prepared: Prepared[], message: (files: string[]) => string) {
  const files = prepared.flatMap((content) => (content.changed ? content.files : []))
  if (files.length === 0) return
  try {
    await store.commit(files, message(files.map(({ path }) => path)))
  } catch (error) {
    if (error instanceof StaleShaError) throw new ContentProblemsError(racedProblems(prepared, error.message, 'stale'))
    if (error instanceof EntryExistsError)
      throw new ContentProblemsError(racedProblems(prepared, error.message, 'exists'))
    throw error
  }
}

export async function saveContents(
  source: SaveSource,
  contents: ContentChange[],
  message: (files: string[]) => string,
): Promise<SavedContent[]> {
  const { store } = source
  const references = sharedLists(source)
  const prepared = await Promise.all(
    contents.map((content) =>
      'target' in content ? prepareEdit(store, references, content) : prepareCreation(store, references, content),
    ),
  )
  const problems = problemsOf(prepared)
  if (problems.length > 0) throw new ContentProblemsError(problems)
  await commitPrepared(store, prepared, message)
  return prepared.map(({ changed, files }) => ({
    changed,
    files: files.map(({ path, text }) => ({ path, sha: gitBlobSha(text) })),
  }))
}

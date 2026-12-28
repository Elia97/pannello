import type { EntryFormat } from './collections.ts'
import { contentLanguages } from './collections.ts'
import { allOrProblems, type ContentAddress, locate, locateNewEntry, requestedLanguage } from './content-address.ts'
import type { ContentSource } from './content-list.ts'
import { patchValues } from './content-patch.ts'
import { describeObject } from './fields.ts'
import { messages } from './messages.ts'
import type { Values } from './records.ts'
import { PanelError } from './save.ts'
import {
  type ContentChange,
  type ContentProblem,
  ContentProblemsError,
  type ProblemReason,
  type SavedContent,
  saveContents,
} from './save-contents.ts'

interface SaveChange extends ContentAddress {
  lang?: string | undefined
  sha?: string | undefined
  create?: true | undefined
  values?: Values | undefined
  body?: string | undefined
}

export interface SaveRequest {
  contents: SaveChange[]
}

interface Planned {
  name: string
  change: ContentChange
  problems: Partial<Record<ProblemReason, string>>
  answer(saved: SavedContent): Record<string, unknown>
}

function nameOf({ page, section, collection, entry }: ContentAddress, lang: string | undefined): string {
  return messages.contentName([page ?? collection, section ?? entry].filter(Boolean).join('/'), lang)
}

function requireBody(format: EntryFormat, body: string | undefined): void {
  if (body !== undefined && format !== 'markdown') throw new PanelError('BAD_REQUEST', messages.noBody)
}

function planEdit(source: ContentSource, change: SaveChange, baseSha: string, lang: string | undefined): Planned {
  const { address, file, schema, format, contentLang, missing } = locate(source, change, lang)
  const name = nameOf(address, contentLang)
  requireBody(format, change.body)
  return {
    name,
    change: {
      target: { file, schema, format, lang: contentLang },
      baseSha,
      revise: (written) => ({
        ...patchValues(describeObject(schema), written.values, change.values ?? {}),
        body: change.body ?? written.body,
      }),
    },
    problems: { missing, unreadable: messages.unreadableFile(file), stale: messages.staleContent },
    answer: ({ changed, files }) => ({
      ...address,
      ...(contentLang !== undefined && { lang: contentLang }),
      changed,
      sha: files[0]?.sha,
    }),
  }
}

function planCreation(source: ContentSource, change: SaveChange, lang: string | undefined): Planned {
  const entry = locateNewEntry(source, change, lang)
  const { definition } = entry
  const address = { collection: change.collection, entry: change.entry }
  const name = nameOf(address, undefined)
  requireBody(definition.format, change.body)
  const written = contentLanguages(definition, source.languages)
  return {
    name,
    change: {
      entry,
      content: { ...patchValues(describeObject(definition.schema), {}, change.values ?? {}), body: change.body ?? '' },
    },
    problems: { exists: messages.entryTaken, stale: messages.staleCreation },
    answer: ({ files }) => {
      const shas = Object.fromEntries(written.map((own, index) => [own, files[index]?.sha]))
      return { ...address, created: true, ...(written.length > 1 ? { shas } : { sha: files[0]?.sha }) }
    },
  }
}

function planChange(source: ContentSource, change: SaveChange): Planned {
  const { sha, create, lang: asked } = change
  const lang = requestedLanguage(source.languages, asked)
  if (create && sha === undefined) return planCreation(source, change, lang)
  if (!create && sha !== undefined) return planEdit(source, change, sha, lang)
  throw new PanelError('BAD_REQUEST', messages.shaOrCreate)
}

async function plan(source: ContentSource, change: SaveChange, index: number): Promise<Planned> {
  try {
    return planChange(source, change)
  } catch (error) {
    if (!(error instanceof PanelError)) throw error
    throw new PanelError(error.code, `${nameOf(change, undefined) || messages.contentAt(index + 1)}: ${error.message}`)
  }
}

function problemText(planned: Planned[], { index, reason, errors }: ContentProblem): string {
  const { name = '', problems = {} } = planned[index] ?? {}
  const message = problems[reason] ?? (reason === 'repeated' ? messages.repeatedContent : messages.wrongFields)
  const fields = Object.entries(errors).map(
    ([field, error]) => `- ${field.replace(/^content\.?/, '') || messages.wholeContent}: ${error}`,
  )
  return [`${name}: ${message}`, ...fields].join('\n')
}

async function savePlanned(source: ContentSource, planned: Planned[]): Promise<SavedContent[]> {
  const changes = planned.map(({ change }) => change)
  try {
    return await saveContents(source, changes, messages.claudeCommit)
  } catch (error) {
    if (!(error instanceof ContentProblemsError)) throw error
    throw new PanelError('BAD_REQUEST', error.problems.map((problem) => problemText(planned, problem)).join('\n'))
  }
}

export async function saveRequested(source: ContentSource, { contents }: SaveRequest) {
  try {
    const planned = await allOrProblems(contents.map((change, index) => plan(source, change, index)))
    const saved = await savePlanned(source, planned)
    return planned.flatMap(({ answer }, index) => {
      const own = saved[index]
      return own ? [answer(own)] : []
    })
  } catch (error) {
    if (!(error instanceof PanelError)) throw error
    throw new PanelError(error.code, `${messages.nothingSaved}\n${error.message}`)
  }
}

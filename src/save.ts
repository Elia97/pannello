import {
  ContentConflictError,
  type ContentStore,
  NothingToPublishError,
  type Preview,
  type PublishResult,
  StaleShaError,
  UnprotectedBaseError,
} from './content-store.ts'
import { describeObject, formDataToValues } from './fields.ts'
import { messages } from './messages.ts'
import { findTarget, type PanelLanguages, type PanelPages } from './sections.ts'
import { validateContent } from './validation.ts'
import { rewriteYaml } from './yaml-document.ts'

export type PanelErrorCode = 'BAD_REQUEST' | 'UNAUTHORIZED' | 'FORBIDDEN' | 'CONFLICT'

export class PanelError extends Error {
  readonly code: PanelErrorCode

  constructor(code: PanelErrorCode, message: string) {
    super(message)
    this.code = code
  }
}

export interface SaveResult {
  page: string
  section: string
  lang: string | undefined
  sha: string
  changed: boolean
}

function requireStore(store: ContentStore | undefined): ContentStore {
  if (!store) throw new PanelError('FORBIDDEN', messages.inactive)
  return store
}

export async function saveSection(
  pages: PanelPages,
  languages: PanelLanguages | null,
  store: ContentStore | undefined,
  data: FormData,
): Promise<SaveResult> {
  const active = requireStore(store)
  const target = findTarget(pages, languages, {
    page: data.get('page'),
    section: data.get('section'),
    lang: data.get('lang'),
  })
  const baseSha = data.get('sha')
  if (!target || typeof baseSha !== 'string') throw new PanelError('BAD_REQUEST', messages.missingSection)
  const values = formDataToValues(describeObject(target.entry.schema), data)
  if (!validateContent(target.entry.schema, values).success) throw new PanelError('BAD_REQUEST', messages.invalid)

  const { page, section, lang } = target
  const current = await active.read(target.file)
  const text = rewriteYaml(current.text, values as Parameters<typeof rewriteYaml>[1])
  if (text === current.text && current.sha === baseSha) return { page, section, lang, sha: current.sha, changed: false }
  try {
    const saved = await active.write(target.file, text, baseSha, messages.commit(target.file))
    return { page, section, lang, sha: saved.sha, changed: true }
  } catch (error) {
    if (error instanceof StaleShaError) throw new PanelError('CONFLICT', messages.stale)
    throw error
  }
}

export async function publishContent(store: ContentStore | undefined): Promise<PublishResult> {
  const active = requireStore(store)
  if (!active.publish) throw new PanelError('BAD_REQUEST', messages.localPublish)
  try {
    return await active.publish()
  } catch (error) {
    if (error instanceof UnprotectedBaseError) throw new PanelError('FORBIDDEN', messages.unprotected)
    if (error instanceof NothingToPublishError) throw new PanelError('BAD_REQUEST', messages.nothingToPublish)
    if (error instanceof ContentConflictError) throw new PanelError('CONFLICT', messages.publishConflict)
    throw error
  }
}

export async function previewContent(store: ContentStore | undefined): Promise<Preview | null> {
  const active = requireStore(store)
  return (await active.preview?.()) ?? null
}

import { z } from 'astro/zod'

import { type ContentStore, type PublishResult, StaleShaError } from './content-store.ts'
import { describeObject, formDataToValues } from './fields.ts'
import { messages } from './messages.ts'
import { findSection, type PanelSections } from './sections.ts'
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
  section: string
  sha: string
  changed: boolean
}

function requireStore(store: ContentStore | undefined): ContentStore {
  if (!store) throw new PanelError('FORBIDDEN', messages.inactive)
  return store
}

export async function saveSection(
  sections: PanelSections,
  store: ContentStore | undefined,
  data: FormData,
): Promise<SaveResult> {
  const active = requireStore(store)
  const id = data.get('section')
  const baseSha = data.get('sha')
  const section = findSection(sections, id)
  if (!section || typeof id !== 'string' || typeof baseSha !== 'string') {
    throw new PanelError('BAD_REQUEST', messages.missingSection)
  }
  const values = formDataToValues(describeObject(section.schema), data)
  const parsed = section.schema.safeParse(values)
  if (!parsed.success) throw new PanelError('BAD_REQUEST', z.prettifyError(parsed.error))

  const current = await active.read(section.file)
  const text = rewriteYaml(current.text, values as Parameters<typeof rewriteYaml>[1])
  if (text === current.text && current.sha === baseSha) return { section: id, sha: current.sha, changed: false }
  try {
    const saved = await active.write(section.file, text, baseSha, messages.commit(id))
    return { section: id, sha: saved.sha, changed: true }
  } catch (error) {
    if (error instanceof StaleShaError) throw new PanelError('CONFLICT', messages.stale)
    throw error
  }
}

export async function publishContent(store: ContentStore | undefined): Promise<PublishResult> {
  const active = requireStore(store)
  if (!active.publish) throw new PanelError('BAD_REQUEST', messages.localPublish)
  return active.publish()
}

import { messages } from './messages.ts'

export type NoticeTone = 'success' | 'error' | 'wait' | 'info'

export interface Notice {
  tone: NoticeTone
  title: string
  detail: string
}

export function notice(tone: NoticeTone, message: string): Notice {
  const end = message.indexOf('. ')
  if (end === -1) return { tone, title: message, detail: '' }
  return { tone, title: message.slice(0, end + 1), detail: message.slice(end + 2) }
}

const OUTCOMES: ReadonlyMap<string | null, Notice> = new Map([
  ['saved', notice('success', messages.saved)],
  ['unchanged', notice('info', messages.unchanged)],
  ['created', notice('success', messages.created)],
  ['removed', notice('success', messages.removed)],
  ['missing', notice('info', messages.entryMissing)],
  ['published', notice('success', messages.published)],
  ['link-sent', notice('success', messages.linkSent)],
  ['signed-out', notice('info', messages.signedOut)],
])

export function outcomeNotice(outcome: string | null): Notice | undefined {
  return OUTCOMES.get(outcome)
}

export function failureNotice(message: string): Notice {
  return notice(message === messages.nothingToPublish ? 'info' : 'error', message)
}

export function pageNotice(
  failure: string | undefined,
  fieldError: string | undefined,
  outcome: string | null,
): Notice | undefined {
  if (failure === undefined) return outcomeNotice(outcome)
  return failure === fieldError ? undefined : failureNotice(failure)
}

export function noticedTitle(shown: Notice | undefined, title: string): string {
  return shown ? `${shown.title} · ${title}` : title
}

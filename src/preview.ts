import { actions } from 'astro:actions'

import type { Preview } from './content-store.ts'
import { messages } from './messages.ts'

export const PREVIEW_INTERVAL_MS = 5_000
export const PREVIEW_ATTEMPTS = 60

function show(box: HTMLElement, text: string, url?: string): void {
  box.replaceChildren()
  if (url) {
    const link = document.createElement('a')
    link.href = url
    link.target = '_blank'
    link.rel = 'noopener'
    link.textContent = messages.previewReady
    box.append(`${messages.previewLabel} `, link)
  } else box.textContent = text
  box.hidden = false
}

async function fetchPreview(): Promise<Preview | null> {
  try {
    const { data, error } = await actions.panel.preview(new FormData())
    if (error) throw error
    return data ?? null
  } catch (error) {
    console.error('[panel:preview]', error)
    return null
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export async function watchPreview(box: HTMLElement): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    const preview = await fetchPreview()
    if (!preview) {
      box.hidden = true
      return
    }
    if (preview.state === 'ready') return show(box, '', preview.url)
    if (preview.state === 'failed') return show(box, messages.previewFailed)
    if (attempt >= PREVIEW_ATTEMPTS) return show(box, messages.previewLate)
    show(box, messages.previewPending)
    await sleep(PREVIEW_INTERVAL_MS)
  }
}

const box = document.querySelector<HTMLElement>('[data-panel-preview]')
if (box) void watchPreview(box)

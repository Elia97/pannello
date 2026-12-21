import { actions } from 'astro:actions'

import type { Preview } from './content-store.ts'

export const PREVIEW_INTERVAL_MS = 5_000
export const PREVIEW_ATTEMPTS = 60

type Shown = Preview['state'] | 'late'

function show(box: HTMLElement, state?: Shown, url?: string): void {
  const link = box.querySelector<HTMLAnchorElement>('[data-preview-link]')
  if (url && link) link.href = url
  for (const part of box.querySelectorAll<HTMLElement>('[data-preview]')) part.hidden = part.dataset.preview !== state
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
    if (preview?.state !== 'pending') return show(box, preview?.state, preview?.url)
    if (attempt >= PREVIEW_ATTEMPTS) return show(box, 'late')
    show(box, 'pending')
    await sleep(PREVIEW_INTERVAL_MS)
  }
}

const box = document.querySelector<HTMLElement>('[data-panel-preview]')
if (box) void watchPreview(box)

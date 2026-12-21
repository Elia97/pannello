// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const preview = vi.fn()
vi.mock('astro:actions', () => ({ actions: { panel: { preview } } }))

const BOX = `<div data-panel-preview>
  <p data-preview="pending" hidden></p>
  <p data-preview="ready" hidden><a data-preview-link></a></p>
  <p data-preview="failed" hidden></p>
  <p data-preview="late" hidden></p>
</div>`
document.body.innerHTML = BOX
preview.mockResolvedValue({ data: null })
const { PREVIEW_ATTEMPTS, PREVIEW_INTERVAL_MS, watchPreview } = await import('./preview.ts')

const box = () => document.querySelector('[data-panel-preview]') as HTMLElement
const shown = () =>
  [...box().querySelectorAll<HTMLElement>('[data-preview]:not([hidden])')].map((part) => part.dataset.preview)
const READY = { data: { state: 'ready', url: 'https://site-abc.vercel.app' } }
const PENDING = { data: { state: 'pending' } }

beforeEach(() => {
  document.body.innerHTML = BOX
  preview.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('l’anteprima di Vercel', () => {
  it('al caricamento chiede l’anteprima, e senza ramo dei contenuti resta nascosta', () => {
    expect(shown()).toEqual([])
  })

  it('mostra il link quando il deploy è pronto', async () => {
    preview.mockResolvedValue(READY)
    await watchPreview(box())
    const link = box().querySelector('a') as HTMLAnchorElement
    expect(shown()).toEqual(['ready'])
    expect(link.href).toBe('https://site-abc.vercel.app/')
  })

  it('aspetta il deploy in preparazione e riprova finché è pronto', async () => {
    vi.useFakeTimers()
    preview.mockResolvedValueOnce(PENDING).mockResolvedValueOnce(READY)
    const watching = watchPreview(box())
    await vi.advanceTimersByTimeAsync(0)
    expect(shown()).toEqual(['pending'])
    await vi.advanceTimersByTimeAsync(PREVIEW_INTERVAL_MS)
    await watching
    expect(preview).toHaveBeenCalledTimes(2)
    expect(shown()).toEqual(['ready'])
  })

  it('smette di riprovare dopo l’ultimo tentativo', async () => {
    vi.useFakeTimers()
    preview.mockResolvedValue(PENDING)
    const watching = watchPreview(box())
    await vi.advanceTimersByTimeAsync(PREVIEW_INTERVAL_MS * PREVIEW_ATTEMPTS)
    await watching
    expect(preview).toHaveBeenCalledTimes(PREVIEW_ATTEMPTS)
    expect(shown()).toEqual(['late'])
  })

  it('dice quando il deploy è fallito', async () => {
    preview.mockResolvedValue({ data: { state: 'failed' } })
    await watchPreview(box())
    expect(shown()).toEqual(['failed'])
  })

  it('un errore dell’Action o della rete nasconde l’anteprima e finisce nel log', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    preview.mockResolvedValue({ error: new Error('FORBIDDEN') })
    await watchPreview(box())
    expect(shown()).toEqual([])
    preview.mockRejectedValue(new TypeError('offline'))
    await watchPreview(box())
    expect(log).toHaveBeenCalledTimes(2)
  })
})

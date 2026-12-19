// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const preview = vi.fn()
vi.mock('astro:actions', () => ({ actions: { panel: { preview } } }))

document.body.innerHTML = '<p data-panel-preview hidden></p>'
preview.mockResolvedValue({ data: null })
const { PREVIEW_ATTEMPTS, PREVIEW_INTERVAL_MS, watchPreview } = await import('./preview.ts')

const box = () => document.querySelector('[data-panel-preview]') as HTMLElement
const READY = { data: { state: 'ready', url: 'https://site-abc.vercel.app' } }
const PENDING = { data: { state: 'pending' } }

beforeEach(() => {
  document.body.innerHTML = '<p data-panel-preview hidden></p>'
  preview.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('l’anteprima di Vercel', () => {
  it('al caricamento chiede l’anteprima, e senza ramo dei contenuti resta nascosta', () => {
    expect(box().hidden).toBe(true)
  })

  it('mostra il link quando il deploy è pronto', async () => {
    preview.mockResolvedValue(READY)
    await watchPreview(box())
    const link = box().querySelector('a') as HTMLAnchorElement
    expect(box().hidden).toBe(false)
    expect(box().textContent).toBe('Anteprima delle modifiche salvate: Apri l’anteprima')
    expect([link.href, link.target, link.rel]).toEqual(['https://site-abc.vercel.app/', '_blank', 'noopener'])
  })

  it('aspetta il deploy in preparazione e riprova finché è pronto', async () => {
    vi.useFakeTimers()
    preview.mockResolvedValueOnce(PENDING).mockResolvedValueOnce(READY)
    const watching = watchPreview(box())
    await vi.advanceTimersByTimeAsync(0)
    expect(box().textContent).toBe('Anteprima in preparazione…')
    await vi.advanceTimersByTimeAsync(PREVIEW_INTERVAL_MS)
    await watching
    expect(preview).toHaveBeenCalledTimes(2)
    expect(box().querySelector('a')).not.toBeNull()
  })

  it('smette di riprovare dopo l’ultimo tentativo', async () => {
    vi.useFakeTimers()
    preview.mockResolvedValue(PENDING)
    const watching = watchPreview(box())
    await vi.advanceTimersByTimeAsync(PREVIEW_INTERVAL_MS * PREVIEW_ATTEMPTS)
    await watching
    expect(preview).toHaveBeenCalledTimes(PREVIEW_ATTEMPTS)
    expect(box().textContent).toBe('L’anteprima non è ancora pronta: ricarica la pagina fra qualche minuto.')
  })

  it('dice quando il deploy è fallito', async () => {
    preview.mockResolvedValue({ data: { state: 'failed' } })
    await watchPreview(box())
    expect(box().textContent).toContain('non si è costruita')
  })

  it('un errore dell’Action o della rete nasconde l’anteprima e finisce nel log', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    preview.mockResolvedValue({ error: new Error('FORBIDDEN') })
    box().hidden = false
    await watchPreview(box())
    expect(box().hidden).toBe(true)
    preview.mockRejectedValue(new TypeError('offline'))
    await watchPreview(box())
    expect(log).toHaveBeenCalledTimes(2)
  })
})

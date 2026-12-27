// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeUpload } from '../test/fake-upload.ts'

const signUpload = vi.fn()
vi.mock('astro:actions', () => ({ actions: { panel: { signUpload } } }))

const { uploadFile } = await import('./upload.ts')

const SIGNED = { url: 'https://api.cloudinary.com/v1_1/demo/video/upload', fields: { signature: 'sig' } }
const CURRENT = 'https://res.cloudinary.com/demo/video/upload/v1/before.mp4'
const UPLOADED = 'https://res.cloudinary.com/demo/video/upload/v2/reel.mov'

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector) as T
const video = () => find<HTMLVideoElement>('video')
const bar = () => find<HTMLProgressElement>('progress')
const percent = () => find('[data-upload-percent]').textContent
const value = () => find<HTMLInputElement>('[data-upload-src]').value
const status = () => find('[data-upload-status]')

function choose(content = '\x00\x00\x00\x20ftypqt  '): HTMLInputElement {
  const input = find<HTMLInputElement>('[data-upload-file]')
  Object.defineProperty(input, 'files', { value: [new File([content], 'reel.mov')], configurable: true })
  return input
}

async function startUpload() {
  const requests = fakeUpload()
  const upload = uploadFile(choose())
  await vi.waitFor(() => expect(requests).toHaveLength(1))
  return { upload, sent: requests[0] as (typeof requests)[number] }
}

beforeEach(() => {
  signUpload.mockResolvedValue({ data: SIGNED })
  document.body.innerHTML = `
    <div data-upload="video">
      <input type="hidden" value="${CURRENT}" data-upload-src />
      <video src="${CURRENT}" data-upload-preview></video>
      <span data-upload-empty hidden>empty</span>
      <input type="file" data-upload-file />
      <span data-upload-label></span>
      <button type="button" data-upload-remove>remove</button>
      <progress data-upload-progress></progress><span data-upload-percent></span>
      <p data-upload-status></p>
    </div>`
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  signUpload.mockReset()
})

describe('il caricamento di un video', () => {
  it('dice a che punto è, poi che manca l’ultimo passo, e alla fine mostra il video', async () => {
    const pause = vi.spyOn(video(), 'pause')
    const { upload, sent } = await startUpload()
    const [request] = signUpload.mock.lastCall as [FormData]
    expect([request.get('kind'), sent.url]).toEqual(['video', SIGNED.url])
    expect(pause).toHaveBeenCalledOnce()
    expect([bar().getAttribute('value'), percent()]).toEqual(['0', '0%'])
    sent.progress(426, 1000)
    expect([bar().getAttribute('value'), percent()]).toEqual(['0.426', '42%'])
    expect(status().textContent).toBe('Caricamento del video in corso: può durare qualche minuto…')
    sent.progress(1000, 1000)
    expect([bar().hasAttribute('value'), percent()]).toEqual([false, ''])
    expect(status().textContent).toBe('Video inviato: manca ancora qualche secondo…')
    sent.respond(200, { secure_url: UPLOADED })
    await upload
    expect([value(), video().getAttribute('src'), video().hidden]).toEqual([UPLOADED, UPLOADED, false])
    expect(status().textContent).toBe('Video caricato: salva le modifiche per tenerlo.')
  })

  it('un file che non è un video, o troppo grande, non parte e lascia il campo com’era', async () => {
    const requests = fakeUpload()
    await uploadFile(choose('ciao'))
    expect(status().textContent).toBe('Questo file non è un video MP4, MOV o WebM: scegline un altro.')
    const input = choose()
    Object.defineProperty(input.files?.[0], 'size', { value: 100 * 1024 * 1024 + 1 })
    await uploadFile(input)
    expect(status().textContent).toBe('Il video supera i 100 MB: riducilo, o scegline un altro.')
    expect([value(), video().getAttribute('src'), signUpload.mock.calls, requests]).toEqual([CURRENT, CURRENT, [], []])
  })

  it('se la rete cade il campo torna com’era, e si può riprovare', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { upload, sent } = await startUpload()
    sent.fail()
    await upload
    expect([value(), video().getAttribute('src')]).toEqual([CURRENT, CURRENT])
    expect(status().textContent).toBe('Il video non si è caricato: riprova.')
    expect(find<HTMLInputElement>('[data-upload-file]').disabled).toBe(false)
  })

  it('«Togli» svuota il campo e ferma il video', () => {
    const load = vi.spyOn(video(), 'load')
    find('[data-upload-remove]').click()
    expect([value(), video().hasAttribute('src'), video().hidden]).toEqual(['', false, true])
    expect(load).toHaveBeenCalledOnce()
    expect(status().textContent).toBe('Video tolto: salva le modifiche per confermare.')
  })
})

// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeUpload } from '../test/fake-upload.ts'

const signUpload = vi.fn()
vi.mock('astro:actions', () => ({ actions: { panel: { signUpload } } }))

const { uploadFile } = await import('./upload.ts')

const SIGNED = { url: 'https://api.cloudinary.com/v1_1/demo/image/upload', fields: { signature: 'sig' } }
const UPLOADED = 'https://res.cloudinary.com/demo/image/upload/v1/men%C3%B9_a1b2c3.pdf'

function render(src = '') {
  document.body.innerHTML = `
    <div data-upload="pdf">
      <input type="hidden" value="${src}" data-upload-src />
      <a data-upload-preview ${src ? `href="${src}"` : 'hidden'}><span data-upload-name></span></a>
      <span data-upload-empty>empty</span>
      <input type="file" data-upload-file />
      <span data-upload-label></span>
      <button type="button" data-upload-remove>remove</button>
      <p data-upload-status></p>
    </div>`
}

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector) as T
const link = () => find<HTMLAnchorElement>('[data-upload-preview]')
const value = () => find<HTMLInputElement>('[data-upload-src]').value
const status = () => find('[data-upload-status]')
const label = () => find('[data-upload-label]').textContent

function choose(file: File): HTMLInputElement {
  const input = find<HTMLInputElement>('[data-upload-file]')
  Object.defineProperty(input, 'files', { value: [file], configurable: true })
  return input
}

const pdf = (content = '%PDF-1.7') => new File([content], 'menù.pdf', { type: 'application/pdf' })

function respond(code: number, body: unknown) {
  return fakeUpload((sent) => sent.respond(code, body))
}

beforeEach(() => render())

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  signUpload.mockReset()
})

describe('il caricamento di un PDF', () => {
  it('chiede la firma di un PDF e mostra il nome del file, con il link', async () => {
    signUpload.mockResolvedValue({ data: SIGNED })
    respond(200, { secure_url: UPLOADED })
    await uploadFile(choose(pdf()))
    const [request] = signUpload.mock.lastCall as [FormData]
    expect(request.get('kind')).toBe('pdf')
    expect(value()).toBe(UPLOADED)
    expect([link().getAttribute('href'), link().textContent]).toEqual([UPLOADED, 'menù_a1b2c3.pdf'])
    expect([link().hidden, find('[data-upload-empty]').hidden]).toEqual([false, true])
    expect([label(), status().textContent]).toEqual([
      'Carica un altro PDF',
      'PDF caricato: salva le modifiche per tenerlo.',
    ])
  })

  it('un file che non è un PDF, anche con il nome di un PDF, o troppo grande non parte e lascia il campo com’era', async () => {
    render('/listino.pdf')
    const requests = fakeUpload()
    const big = pdf()
    Object.defineProperty(big, 'size', { value: 10 * 1024 * 1024 + 1 })
    for (const [file, message] of [
      [pdf('PK'), 'Questo file non è un PDF: scegline un altro.'],
      [big, 'Il PDF supera i 10 MB: riducilo, o scegline un altro.'],
    ] as const) {
      const input = choose(file)
      await uploadFile(input)
      expect([status().textContent, status().className]).toEqual([message, 'panel-hint--error'])
      expect([value(), link().getAttribute('href'), input.disabled]).toEqual(['/listino.pdf', '/listino.pdf', false])
    }
    expect(signUpload).not.toHaveBeenCalled()
    expect(requests).toEqual([])
  })

  it('un rifiuto di Cloudinary e «Togli» parlano di un PDF', async () => {
    render('/listino.pdf')
    signUpload.mockResolvedValue({ data: SIGNED })
    respond(400, { error: { message: 'File size too large' } })
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await uploadFile(choose(pdf()))
    expect(status().textContent).toBe('Il PDF non si è caricato: riprova.')
    find('[data-upload-remove]').click()
    expect([value(), link().hasAttribute('href'), link().textContent]).toEqual(['', false, ''])
    expect([label(), status().textContent]).toEqual(['Carica un PDF', 'PDF tolto: salva le modifiche per confermare.'])
  })
})

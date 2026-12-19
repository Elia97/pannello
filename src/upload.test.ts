// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const signUpload = vi.fn()
vi.mock('astro:actions', () => ({ actions: { panel: { signUpload } } }))

const { onChange, uploadImage } = await import('./upload.ts')

const SIGNED = {
  url: 'https://api.cloudinary.com/v1_1/demo/image/upload',
  fields: { api_key: '123', signature: 'sig' },
}
const UPLOADED = 'https://res.cloudinary.com/demo/image/upload/v1/cat.jpg'

function render(src = '') {
  document.body.innerHTML = `
    <p data-panel-status class="panel-status"></p>
    <div data-image>
      <img data-image-preview ${src ? `src="${src}"` : 'hidden'} />
      <input name="content.photo.src" value="${src}" data-image-src />
      <input type="file" data-image-file />
    </div>`
}

const preview = () => document.querySelector<HTMLImageElement>('[data-image-preview]') as HTMLImageElement
const srcInput = () => document.querySelector<HTMLInputElement>('[data-image-src]') as HTMLInputElement
const status = () => document.querySelector('[data-panel-status]') as HTMLElement

function fileInput(file?: File): HTMLInputElement {
  const input = document.querySelector<HTMLInputElement>('[data-image-file]') as HTMLInputElement
  Object.defineProperty(input, 'files', { value: file ? [file] : [], configurable: true })
  return input
}

const cat = () => new File(['x'], 'cat.jpg', { type: 'image/jpeg' })

function respond(status: number, body: unknown) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(body), { status }))
}

beforeEach(() => render())

afterEach(() => {
  vi.restoreAllMocks()
  signUpload.mockReset()
})

describe('il caricamento di una foto', () => {
  it('firma, manda la foto a Cloudinary con i campi firmati e scrive l’indirizzo con l’anteprima', async () => {
    signUpload.mockResolvedValue({ data: SIGNED })
    const fetch = respond(200, { secure_url: UPLOADED })
    const input = fileInput(cat())
    await uploadImage(input)
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit]
    const body = init.body as FormData
    expect([url, body.get('api_key'), body.get('signature'), (body.get('file') as File).name]).toEqual([
      SIGNED.url,
      '123',
      'sig',
      'cat.jpg',
    ])
    expect(srcInput().value).toBe(UPLOADED)
    expect([preview().hidden, preview().getAttribute('src')]).toEqual([false, UPLOADED])
    expect(status().textContent).toContain('Foto caricata')
    expect(status().classList.contains('panel-status--error')).toBe(false)
    expect(input.disabled).toBe(false)
  })

  it('mostra il messaggio della firma rifiutata, e non chiama Cloudinary', async () => {
    signUpload.mockResolvedValue({ error: { message: 'Il caricamento delle foto non è configurato su questo sito.' } })
    const fetch = vi.spyOn(globalThis, 'fetch')
    await uploadImage(fileInput(cat()))
    expect(fetch).not.toHaveBeenCalled()
    expect(status().textContent).toContain('non è configurato')
    expect(status().classList.contains('panel-status--error')).toBe(true)
  })

  it('un rifiuto di Cloudinary lascia il campo com’era e registra il motivo', async () => {
    render('/placeholder.jpg')
    signUpload.mockResolvedValue({ data: SIGNED })
    respond(400, { error: { message: 'Invalid Signature' } })
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await uploadImage(fileInput(cat()))
    expect(srcInput().value).toBe('/placeholder.jpg')
    expect(status().textContent).toContain('non si è caricata')
    expect(log).toHaveBeenCalledWith(
      '[panel:upload]',
      expect.objectContaining({ message: expect.stringContaining('Invalid Signature') }),
    )
  })

  it('senza un file non fa niente', async () => {
    await uploadImage(fileInput())
    expect(signUpload).not.toHaveBeenCalled()
  })
})

describe('onChange', () => {
  it('carica alla scelta del file, e aggiorna l’anteprima quando si scrive l’indirizzo', async () => {
    signUpload.mockResolvedValue({ error: { message: 'no' } })
    fileInput(cat()).dispatchEvent(new Event('change', { bubbles: true }))
    await vi.waitFor(() => expect(signUpload).toHaveBeenCalledTimes(1))
    srcInput().value = ' /new.jpg '
    srcInput().dispatchEvent(new Event('change', { bubbles: true }))
    expect([preview().hidden, preview().getAttribute('src')]).toEqual([false, '/new.jpg'])
    srcInput().value = 'ftp://example.com/x.jpg'
    onChange({ target: srcInput() } as unknown as Event)
    expect([preview().hidden, preview().getAttribute('src')]).toEqual([true, '/new.jpg'])
  })

  it('ignora gli altri campi e quelli fuori da un campo immagine', () => {
    document.body.insertAdjacentHTML('beforeend', '<input id="other" /><input id="loose" data-image-src />')
    onChange({ target: document.querySelector('#other') } as unknown as Event)
    onChange({ target: document.querySelector('#loose') } as unknown as Event)
    onChange({ target: document.body } as unknown as Event)
    expect(signUpload).not.toHaveBeenCalled()
  })
})

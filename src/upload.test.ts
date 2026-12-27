// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeUpload } from '../test/fake-upload.ts'

const signUpload = vi.fn()
vi.mock('astro:actions', () => ({ actions: { panel: { signUpload } } }))

const { onChange, onClick, uploadFile } = await import('./upload.ts')

const SIGNED = {
  url: 'https://api.cloudinary.com/v1_1/demo/image/upload',
  fields: { api_key: '123', signature: 'sig' },
}
const UPLOADED = 'https://res.cloudinary.com/demo/image/upload/v1/cat.jpg'

function render(src = '') {
  document.body.innerHTML = `
    <fieldset data-photo>
      <div data-upload="image">
        <input type="hidden" name="content.photo.src" value="${src}" data-upload-src />
        <img data-upload-preview ${src ? `src="${src}"` : 'hidden'} />
        <span data-upload-empty ${src ? 'hidden' : ''}>empty</span>
        <input type="file" data-upload-file />
        <span data-upload-label></span>
        <button type="button" data-upload-remove ${src ? '' : 'hidden'}><b>remove</b></button>
        <p data-upload-status></p>
      </div>
      <input type="text" name="content.photo.alt" value="A cat" />
    </fieldset>`
}

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector) as T
const preview = () => find<HTMLImageElement>('[data-upload-preview]')
const srcInput = () => find<HTMLInputElement>('[data-upload-src]')
const status = () => find('[data-upload-status]')
const label = () => find('[data-upload-label]').textContent
const hidden = () =>
  ['[data-upload-preview]', '[data-upload-empty]', '[data-upload-remove]'].map((selector) => find(selector).hidden)

function fileInput(file?: File): HTMLInputElement {
  const input = find<HTMLInputElement>('[data-upload-file]')
  Object.defineProperty(input, 'files', { value: file ? [file] : [], configurable: true })
  return input
}

const cat = () => new File(['x'], 'cat.jpg', { type: 'image/jpeg' })

function respond(status: number, body: unknown) {
  return fakeUpload((sent) => sent.respond(status, body))
}

beforeEach(() => render())

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  signUpload.mockReset()
})

describe('il caricamento di una foto', () => {
  it('firma, manda la foto a Cloudinary con i campi firmati e scrive l’indirizzo con l’anteprima', async () => {
    signUpload.mockResolvedValue({ data: SIGNED })
    const requests = respond(200, { secure_url: UPLOADED })
    const input = fileInput(cat())
    const changed = vi.fn()
    srcInput().addEventListener('input', changed)
    await uploadFile(input)
    expect(changed).toHaveBeenCalledOnce()
    expect(requests).toHaveLength(1)
    const [{ url, body }] = requests as [(typeof requests)[number]]
    expect([url, body.get('api_key'), body.get('signature'), (body.get('file') as File).name]).toEqual([
      SIGNED.url,
      '123',
      'sig',
      'cat.jpg',
    ])
    expect(srcInput().value).toBe(UPLOADED)
    expect(preview().getAttribute('src')).toBe(UPLOADED)
    expect(hidden()).toEqual([false, true, false])
    expect(label()).toBe('Carica un’altra foto')
    expect(status().textContent).toContain('Foto caricata')
    expect(status().className).toBe('panel-hint--success')
    expect(input.disabled).toBe(false)
  })

  it('mentre carica lo dice accanto alla foto, e spegne il pulsante', async () => {
    render('/placeholder.jpg')
    let answer: (value: unknown) => void = () => undefined
    signUpload.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    const input = fileInput(cat())
    const upload = uploadFile(input)
    const field = find('[data-upload]')
    expect([input.disabled, field.hasAttribute('data-uploading')]).toEqual([true, true])
    expect(find('[data-upload-remove]').hidden).toBe(true)
    expect(status().textContent).toContain('in corso')
    answer({ error: { message: 'no' } })
    await upload
    expect([input.disabled, field.hasAttribute('data-uploading')]).toEqual([false, false])
    expect(find('[data-upload-remove]').hidden).toBe(false)
  })
})

describe('il caricamento nella finestra della foto nel corpo', () => {
  it('dice di inserire la foto nel testo, non di salvare', async () => {
    const dialog = document.createElement('dialog')
    dialog.append(...document.body.children)
    document.body.append(dialog)
    signUpload.mockResolvedValue({ data: SIGNED })
    respond(200, { secure_url: UPLOADED })
    await uploadFile(fileInput(cat()))
    expect(status().textContent).toBe('Foto caricata: ora inseriscila nel testo.')
  })
})

describe('il caricamento che non riesce', () => {
  it('mostra il messaggio della firma rifiutata, e non chiama Cloudinary', async () => {
    signUpload.mockResolvedValue({ error: { message: 'Il caricamento delle foto non è configurato su questo sito.' } })
    const requests = fakeUpload()
    await uploadFile(fileInput(cat()))
    expect(requests).toEqual([])
    expect(status().textContent).toContain('non è configurato')
    expect(status().className).toBe('panel-hint--error')
    expect(label()).toBe('Carica una foto')
  })

  it('un rifiuto di Cloudinary lascia il campo com’era e registra il motivo', async () => {
    render('/placeholder.jpg')
    signUpload.mockResolvedValue({ data: SIGNED })
    respond(400, { error: { message: 'Invalid Signature' } })
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await uploadFile(fileInput(cat()))
    expect([srcInput().value, preview().getAttribute('src')]).toEqual(['/placeholder.jpg', '/placeholder.jpg'])
    expect(status().textContent).toContain('non si è caricata')
    expect(log).toHaveBeenCalledWith(
      '[panel:upload]',
      expect.objectContaining({ message: expect.stringContaining('Invalid Signature') }),
    )
  })

  it('senza un file non fa niente, e senza le parti facoltative carica lo stesso', async () => {
    await uploadFile(fileInput())
    expect(signUpload).not.toHaveBeenCalled()
    for (const part of ['preview', 'empty', 'remove', 'label', 'status']) find(`[data-upload-${part}]`).remove()
    signUpload.mockResolvedValue({ data: SIGNED })
    respond(200, { secure_url: UPLOADED })
    await uploadFile(fileInput(cat()))
    expect(srcInput().value).toBe(UPLOADED)
  })
})

describe('togliere la foto', () => {
  it('svuota l’indirizzo e il testo alternativo, e torna al campo vuoto', () => {
    render('/placeholder.jpg')
    find('[data-upload-remove] b').click()
    expect([srcInput().value, find<HTMLInputElement>('[name="content.photo.alt"]').value]).toEqual(['', ''])
    expect(preview().hasAttribute('src')).toBe(false)
    expect(hidden()).toEqual([true, false, true])
    expect(label()).toBe('Carica una foto')
    expect(status().textContent).toContain('Foto tolta')
    expect(document.activeElement).toBe(find('[data-upload-file]'))
  })

  it('ignora gli altri clic', () => {
    render('/placeholder.jpg')
    find('[data-upload-empty]').click()
    onClick(new Event('click'))
    expect(srcInput().value).toBe('/placeholder.jpg')
  })
})

describe('onChange', () => {
  it('carica alla scelta del file, e ignora gli altri campi', async () => {
    signUpload.mockResolvedValue({ error: { message: 'no' } })
    onChange({ target: srcInput() } as unknown as Event)
    onChange({ target: document.body } as unknown as Event)
    expect(signUpload).not.toHaveBeenCalled()
    fileInput(cat()).dispatchEvent(new Event('change', { bubbles: true }))
    await vi.waitFor(() => expect(signUpload).toHaveBeenCalledTimes(1))
  })
})

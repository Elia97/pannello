// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('astro:actions', () => ({ actions: { panel: { signUpload: vi.fn() } } }))

const { onClick, onClose, onSubmit } = await import('./body-photo.ts')

const PHOTO = 'https://res.cloudinary.com/demo/image/upload/v1/lab.jpg'
const TEXT = 'First paragraph.\n\n\n\nSecond paragraph.'

function render() {
  document.body.innerHTML = `
    <form id="panel-form">
      <button type="button" data-body-photo-open><svg></svg>open</button>
      <textarea name="body"></textarea>
    </form>
    <dialog data-body-photo>
      <form method="dialog">
        <fieldset data-photo>
          <div data-upload="image"><input type="hidden" data-upload-src /><p data-upload-status></p></div>
          <input type="text" name="body-photo.alt" required />
        </fieldset>
        <button type="button" data-body-photo-cancel>cancel</button>
        <button type="submit">insert</button>
      </form>
    </dialog>`
  area().value = TEXT
}

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector) as T
const area = () => find<HTMLTextAreaElement>('textarea')
const dialog = () => find<HTMLDialogElement>('dialog')
const alt = () => find<HTMLInputElement>('[name="body-photo.alt"]')
const src = () => find<HTMLInputElement>('[data-upload-src]')
const status = () => find('[data-upload-status]').textContent

function insert(values: { alt?: string; src?: string }): void {
  alt().value = values.alt ?? ''
  src().value = values.src ?? ''
  find('dialog form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
}

const typed = vi.fn()

beforeEach(() => {
  render()
  typed.mockReset().mockReturnValue(false)
  Object.assign(document, { execCommand: typed })
  find('[data-body-photo-open] svg').dispatchEvent(new Event('click', { bubbles: true }))
})

afterEach(() => vi.restoreAllMocks())

describe('la finestra della foto nel corpo', () => {
  it('si apre dal pulsante accanto al corpo, e «Annulla» la chiude', () => {
    expect(dialog().open).toBe(true)
    find('[data-body-photo-cancel]').click()
    expect(dialog().open).toBe(false)
    onClick(new Event('click'))
    area().click()
    expect(dialog().open).toBe(false)
  })

  it('chiusa, dimentica la foto e il testo alternativo', () => {
    alt().value = 'A lab'
    src().value = PHOTO
    dialog().dispatchEvent(new Event('close'))
    expect([alt().value, src().value]).toEqual(['', ''])
    expect(status()).toContain('JPEG')
  })

  it('chiusa durante un caricamento, tiene la foto che arriva', () => {
    alt().value = 'A lab'
    find('[data-upload]').setAttribute('data-uploading', '')
    dialog().dispatchEvent(new Event('close'))
    expect(alt().value).toBe('A lab')
    onClose(new Event('close'))
  })
})

describe('l’inserimento nel corpo', () => {
  it('scrive la foto nel punto del cursore, con un comando che Ctrl+Z annulla', () => {
    typed.mockReturnValue(true)
    area().setSelectionRange(18, 18)
    insert({ alt: '  A lab ', src: PHOTO })
    expect(typed).toHaveBeenCalledExactlyOnceWith('insertText', false, `![A lab](${PHOTO})`)
    expect(dialog().open).toBe(false)
    expect(document.activeElement).toBe(area())
  })

  it('dove il comando non c’è scrive lo stesso, e lo dice all’anteprima', () => {
    const changed = vi.fn()
    area().addEventListener('input', changed)
    area().setSelectionRange(18, 18)
    insert({ alt: 'A lab', src: PHOTO })
    expect(area().value).toBe(`First paragraph.\n\n![A lab](${PHOTO})\n\nSecond paragraph.`)
    expect(changed).toHaveBeenCalledOnce()
  })

  it('non sostituisce il testo selezionato: la foto entra dopo', () => {
    area().setSelectionRange(0, 5)
    insert({ alt: 'A lab', src: PHOTO })
    expect(area().value).toContain(`First![A lab](${PHOTO}) paragraph.`)
  })

  it('protegge i caratteri che in Markdown hanno un senso', () => {
    insert({ alt: 'The [new] lab_1 \\ `a` *b* <c>', src: PHOTO })
    expect(area().value).toContain('![The \\[new\\] lab\\_1 \\\\ \\`a\\` \\*b\\* \\<c>]')
  })
})

describe('ciò che manca', () => {
  it('senza la foto, o senza un testo alternativo vero, non inserisce e resta aperta', () => {
    insert({ alt: 'A lab' })
    expect(status()).toBe('Carica prima una foto.')
    insert({ alt: '   ', src: PHOTO })
    expect(alt().value).toBe('')
    expect([dialog().open, area().value]).toEqual([true, TEXT])
  })

  it('mentre la foto si carica dice di aspettare', () => {
    find('[data-upload]').setAttribute('data-uploading', '')
    insert({ alt: 'A lab', src: PHOTO })
    expect(status()).toContain('Aspetta')
    expect([dialog().open, area().value]).toEqual([true, TEXT])
  })

  it('ignora gli altri moduli', () => {
    const event = new Event('submit', { bubbles: true, cancelable: true })
    find('#panel-form').dispatchEvent(event)
    onSubmit(new Event('submit'))
    expect(event.defaultPrevented).toBe(false)
  })
})

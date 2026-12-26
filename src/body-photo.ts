import { messages } from './messages.ts'
import { clearUpload, showState } from './upload.ts'

const DIALOG = '[data-body-photo]'

function markdownImage(alt: string, src: string): string {
  return `![${alt.replace(/[\\[\]`*_<]/g, '\\$&')}](${src})`
}

function insertAtCursor(area: HTMLTextAreaElement, text: string): void {
  const cursor = area.selectionEnd
  area.focus()
  area.setSelectionRange(cursor, cursor)
  // execCommand è deprecato, ma i browser tengono fuori da Ctrl+Z ciò che scrive setRangeText.
  if (document.execCommand('insertText', false, text)) return
  area.setRangeText(text, cursor, cursor, 'end')
  area.dispatchEvent(new Event('input', { bubbles: true }))
}

export function onClick({ target }: Event): void {
  if (!(target instanceof Element)) return
  const dialog = document.querySelector<HTMLDialogElement>(DIALOG)
  if (target.closest('[data-body-photo-open]')) dialog?.showModal()
  else if (target.closest('[data-body-photo-cancel]')) dialog?.close()
}

export function onSubmit(event: Event): void {
  const dialog = event.target instanceof Element ? event.target.closest<HTMLDialogElement>(DIALOG) : null
  const field = dialog?.querySelector('[data-upload]')
  const alt = dialog?.querySelector<HTMLInputElement>('input[type="text"]')
  const area = document.querySelector<HTMLTextAreaElement>('textarea[name="body"]')
  if (!(dialog && field && alt && area)) return
  event.preventDefault()
  const src = field.querySelector<HTMLInputElement>('[data-upload-src]')?.value
  alt.value = alt.value.trim()
  if (field.hasAttribute('data-uploading')) showState(field, messages.bodyPhotoWait)
  else if (!src) showState(field, messages.bodyPhotoMissing, 'error')
  else if (alt.reportValidity()) {
    const image = markdownImage(alt.value, src)
    dialog.close()
    insertAtCursor(area, image)
  }
}

export function onClose({ target }: Event): void {
  const field = target instanceof Element && target.matches(DIALOG) ? target.querySelector('[data-upload]') : null
  if (!field || field.hasAttribute('data-uploading')) return
  clearUpload(field)
  showState(field, messages.imageFormats)
}

document.addEventListener('click', onClick)
document.addEventListener('submit', onSubmit)
document.addEventListener('close', onClose, true)

import { actions } from 'astro:actions'

import { isPanelImageSrc } from './image-src.ts'
import { messages } from './messages.ts'
import { isPanelPdfSrc, isPdf, PDF_MAX_MEGABYTES, pdfName } from './pdf-src.ts'

interface SignedUpload {
  url: string
  fields: Record<string, string>
}

interface CloudinaryResponse {
  secure_url?: unknown
  error?: { message?: unknown }
}

type Tone = 'success' | 'error'

interface UploadField {
  kind: 'image' | 'pdf'
  address: 'src' | 'href'
  accepts: (src: string) => boolean
  refuse: (file: File) => Promise<string | undefined>
  texts: Record<'choose' | 'change' | 'uploading' | 'uploaded' | 'failed' | 'removed', string>
}

const IMAGE: UploadField = {
  kind: 'image',
  address: 'src',
  accepts: isPanelImageSrc,
  refuse: async () => undefined,
  texts: {
    choose: messages.imageChoose,
    change: messages.imageChange,
    uploading: messages.uploading,
    uploaded: messages.uploaded,
    failed: messages.uploadFailed,
    removed: messages.imageRemoved,
  },
}

const PDF: UploadField = {
  kind: 'pdf',
  address: 'href',
  accepts: isPanelPdfSrc,
  refuse: async (file) => {
    if (file.size > PDF_MAX_MEGABYTES * 1024 * 1024) return messages.pdfTooBig(PDF_MAX_MEGABYTES)
    return (await isPdf(file)) ? undefined : messages.notPdf
  },
  texts: {
    choose: messages.pdfChoose,
    change: messages.pdfChange,
    uploading: messages.pdfUploading,
    uploaded: messages.pdfUploaded,
    failed: messages.pdfFailed,
    removed: messages.pdfRemoved,
  },
}

function uploadFieldOf(field: Element): UploadField {
  return field.getAttribute('data-upload') === 'pdf' ? PDF : IMAGE
}

export function showState(field: Element, message: string, tone?: Tone): void {
  const status = field.querySelector('[data-upload-status]')
  if (!status) return
  status.textContent = message
  status.classList.toggle('panel-hint--success', tone === 'success')
  status.classList.toggle('panel-hint--error', tone === 'error')
}

function setHidden(field: Element, selector: string, hidden: boolean): void {
  const element = field.querySelector<HTMLElement>(selector)
  if (element) element.hidden = hidden
}

function showFile(field: Element, src: string): void {
  const { address, accepts, texts } = uploadFieldOf(field)
  const shown = accepts(src)
  const preview = field.querySelector('[data-upload-preview]')
  if (shown) preview?.setAttribute(address, src)
  else preview?.removeAttribute(address)
  setHidden(field, '[data-upload-preview]', !shown)
  setHidden(field, '[data-upload-empty]', shown)
  setHidden(field, '[data-upload-remove]', !shown)
  const label = field.querySelector('[data-upload-label]')
  if (label) label.textContent = shown ? texts.change : texts.choose
  const name = field.querySelector('[data-upload-name]')
  if (name) name.textContent = pdfName(src)
}

function signRequest(kind: UploadField['kind']): FormData {
  const request = new FormData()
  request.set('kind', kind)
  return request
}

async function sendToCloudinary(signed: SignedUpload, file: File): Promise<string> {
  const body = new FormData()
  for (const [key, value] of Object.entries(signed.fields)) body.set(key, value)
  body.set('file', file)
  const response = await fetch(signed.url, { method: 'POST', body })
  const result = (await response.json()) as CloudinaryResponse
  if (!response.ok || typeof result.secure_url !== 'string')
    throw new Error(`cloudinary ${response.status}: ${String(result.error?.message)}`)
  return result.secure_url
}

// Un valore scritto da uno script non lancia `input`, che l'anteprima aspetta (canvas.ts).
function announceChange(src: Element | null): void {
  src?.dispatchEvent(new Event('input', { bubbles: true }))
}

export async function uploadFile(input: HTMLInputElement): Promise<void> {
  const file = input.files?.[0]
  const field = input.closest('[data-upload]')
  const src = field?.querySelector<HTMLInputElement>('[data-upload-src]')
  if (!(file && field && src)) return
  const { kind, refuse, texts } = uploadFieldOf(field)
  input.disabled = true
  field.setAttribute('data-uploading', '')
  setHidden(field, '[data-upload-remove]', true)
  showState(field, texts.uploading)
  try {
    const refused = await refuse(file)
    if (refused !== undefined) {
      showState(field, refused, 'error')
      return
    }
    const { data, error } = await actions.panel.signUpload(signRequest(kind))
    if (error) {
      showState(field, error.message, 'error')
      return
    }
    src.value = await sendToCloudinary(data as SignedUpload, file)
    showState(field, field.closest('dialog') ? messages.bodyPhotoUploaded : texts.uploaded, 'success')
  } catch (error) {
    console.error('[panel:upload]', error)
    showState(field, texts.failed, 'error')
  } finally {
    field.removeAttribute('data-uploading')
    showFile(field, src.value)
    input.disabled = false
    input.value = ''
    announceChange(src)
  }
}

export function clearUpload(field: Element): void {
  const src = field.querySelector<HTMLInputElement>('[data-upload-src]')
  if (src) src.value = ''
  const texts = field.closest('[data-photo]')?.querySelectorAll<HTMLInputElement>('input[type="text"]') ?? []
  for (const text of texts) text.value = ''
  showFile(field, '')
}

function removeUpload(field: Element): void {
  clearUpload(field)
  showState(field, uploadFieldOf(field).texts.removed)
  field.querySelector<HTMLElement>('[data-upload-file]')?.focus()
  announceChange(field.querySelector('[data-upload-src]'))
}

export function onChange(event: Event): void {
  const input = event.target
  if (input instanceof HTMLInputElement && input.dataset.uploadFile !== undefined) void uploadFile(input)
}

export function onClick(event: Event): void {
  const button = event.target instanceof Element ? event.target.closest('[data-upload-remove]') : null
  const field = button?.closest('[data-upload]')
  if (field) removeUpload(field)
}

document.addEventListener('change', onChange)
document.addEventListener('click', onClick)

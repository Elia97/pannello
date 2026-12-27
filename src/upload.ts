import { actions } from 'astro:actions'

import { type SignedUpload, sendToCloudinary } from './cloudinary-send.ts'
import { isPanelImageSrc } from './image-src.ts'
import { messages } from './messages.ts'
import { isPanelPdfSrc, isPdf, PDF_MAX_MEGABYTES, pdfName } from './pdf-src.ts'
import { isPanelVideoSrc, isVideo, VIDEO_MAX_MEGABYTES } from './video-src.ts'

type Tone = 'success' | 'error'

interface UploadField {
  kind: 'image' | 'pdf' | 'video'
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

const VIDEO: UploadField = {
  kind: 'video',
  address: 'src',
  accepts: isPanelVideoSrc,
  refuse: async (file) => {
    if (file.size > VIDEO_MAX_MEGABYTES * 1024 * 1024) return messages.videoTooBig(VIDEO_MAX_MEGABYTES)
    return (await isVideo(file)) ? undefined : messages.notVideo
  },
  texts: {
    choose: messages.videoChoose,
    change: messages.videoChange,
    uploading: messages.videoUploading,
    uploaded: messages.videoUploaded,
    failed: messages.videoFailed,
    removed: messages.videoRemoved,
  },
}

function uploadFieldOf(field: Element): UploadField {
  const kind = field.getAttribute('data-upload')
  return [PDF, VIDEO].find((candidate) => candidate.kind === kind) ?? IMAGE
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

function showProgress(field: Element, sent: number): void {
  const bar = field.querySelector('[data-upload-progress]')
  const percent = field.querySelector('[data-upload-percent]')
  if (!(bar && percent)) return
  percent.textContent = sent < 1 ? `${Math.floor(sent * 100)}%` : ''
  if (sent < 1) bar.setAttribute('value', String(sent))
  else {
    bar.removeAttribute('value')
    showState(field, messages.videoProcessing)
  }
}

function showFile(field: Element, src: string): void {
  const { address, accepts, texts } = uploadFieldOf(field)
  const shown = accepts(src)
  const preview = field.querySelector('[data-upload-preview]')
  if (shown) preview?.setAttribute(address, src)
  else preview?.removeAttribute(address)
  // Un video senza più `src` continua a suonare finché non si chiama load() (HTML, attributo `src` di un media).
  if (!shown && preview instanceof HTMLVideoElement) preview.load()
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
  showProgress(field, 0)
  field.querySelector('video')?.pause()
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
    src.value = await sendToCloudinary(data as SignedUpload, file, (sent) => showProgress(field, sent))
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

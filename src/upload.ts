import { actions } from 'astro:actions'

import { isPanelImageSrc } from './image-src.ts'
import { messages } from './messages.ts'

interface SignedUpload {
  url: string
  fields: Record<string, string>
}

interface CloudinaryResponse {
  secure_url?: unknown
  error?: { message?: unknown }
}

type Tone = 'success' | 'error'

export function showState(field: Element, message: string, tone?: Tone): void {
  const status = field.querySelector('[data-image-status]')
  if (!status) return
  status.textContent = message
  status.classList.toggle('panel-hint--success', tone === 'success')
  status.classList.toggle('panel-hint--error', tone === 'error')
}

function setHidden(field: Element, selector: string, hidden: boolean): void {
  const element = field.querySelector<HTMLElement>(selector)
  if (element) element.hidden = hidden
}

function showPhoto(field: Element, src: string): void {
  const shown = isPanelImageSrc(src)
  const preview = field.querySelector('[data-image-preview]')
  if (shown) preview?.setAttribute('src', src)
  else preview?.removeAttribute('src')
  setHidden(field, '[data-image-preview]', !shown)
  setHidden(field, '[data-image-empty]', shown)
  setHidden(field, '[data-image-remove]', !shown)
  const label = field.querySelector('[data-image-label]')
  if (label) label.textContent = shown ? messages.imageChange : messages.imageChoose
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

export async function uploadImage(input: HTMLInputElement): Promise<void> {
  const file = input.files?.[0]
  const field = input.closest('[data-image]')
  const src = field?.querySelector<HTMLInputElement>('[data-image-src]')
  if (!(file && field && src)) return
  input.disabled = true
  field.setAttribute('data-uploading', '')
  setHidden(field, '[data-image-remove]', true)
  showState(field, messages.uploading)
  try {
    const { data, error } = await actions.panel.signUpload(new FormData())
    if (error) {
      showState(field, error.message, 'error')
      return
    }
    src.value = await sendToCloudinary(data as SignedUpload, file)
    showState(field, field.closest('dialog') ? messages.bodyPhotoUploaded : messages.uploaded, 'success')
  } catch (error) {
    console.error('[panel:upload]', error)
    showState(field, messages.uploadFailed, 'error')
  } finally {
    field.removeAttribute('data-uploading')
    showPhoto(field, src.value)
    input.disabled = false
    input.value = ''
    announceChange(src)
  }
}

export function clearPhoto(field: Element): void {
  const src = field.querySelector<HTMLInputElement>('[data-image-src]')
  if (src) src.value = ''
  const texts = field.closest('[data-photo]')?.querySelectorAll<HTMLInputElement>('input[type="text"]') ?? []
  for (const text of texts) text.value = ''
  showPhoto(field, '')
}

function removePhoto(field: Element): void {
  clearPhoto(field)
  showState(field, messages.imageRemoved)
  field.querySelector<HTMLElement>('[data-image-file]')?.focus()
  announceChange(field.querySelector('[data-image-src]'))
}

export function onChange(event: Event): void {
  const input = event.target
  if (input instanceof HTMLInputElement && input.dataset.imageFile !== undefined) void uploadImage(input)
}

export function onClick(event: Event): void {
  const button = event.target instanceof Element ? event.target.closest('[data-image-remove]') : null
  const field = button?.closest('[data-image]')
  if (field) removePhoto(field)
}

document.addEventListener('change', onChange)
document.addEventListener('click', onClick)

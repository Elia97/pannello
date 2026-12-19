import { actions } from 'astro:actions'

import { isPanelImageSrc } from './image-src.ts'
import { messages } from './messages.ts'
import { announce } from './status.ts'

interface SignedUpload {
  url: string
  fields: Record<string, string>
}

interface CloudinaryResponse {
  secure_url?: unknown
  error?: { message?: unknown }
}

function showPreview(field: Element, src: string): void {
  const preview = field.querySelector<HTMLImageElement>('[data-image-preview]')
  if (!preview) return
  const shown = isPanelImageSrc(src)
  preview.hidden = !shown
  if (shown) preview.src = src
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

export async function uploadImage(input: HTMLInputElement): Promise<void> {
  const file = input.files?.[0]
  const field = input.closest('[data-image]')
  const src = field?.querySelector<HTMLInputElement>('[data-image-src]')
  if (!(file && field && src)) return
  input.disabled = true
  announce(messages.uploading)
  try {
    const { data, error } = await actions.panel.signUpload(new FormData())
    if (error) {
      announce(error.message, true)
      return
    }
    src.value = await sendToCloudinary(data as SignedUpload, file)
    showPreview(field, src.value)
    announce(messages.uploaded)
  } catch (error) {
    console.error('[panel:upload]', error)
    announce(messages.uploadFailed, true)
  } finally {
    input.disabled = false
    input.value = ''
  }
}

export function onChange(event: Event): void {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  if (input.dataset.imageFile !== undefined) void uploadImage(input)
  else if (input.dataset.imageSrc !== undefined) {
    const field = input.closest('[data-image]')
    if (field) showPreview(field, input.value.trim())
  }
}

document.addEventListener('change', onChange)

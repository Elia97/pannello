export interface SignedUpload {
  url: string
  fields: Record<string, string>
}

interface CloudinaryResponse {
  secure_url?: unknown
  error?: { message?: unknown }
}

// `fetch` non dice quanto di un file è già partito; XMLHttpRequest sì.
export function sendToCloudinary(
  signed: SignedUpload,
  file: File,
  onProgress: (sent: number) => void,
): Promise<string> {
  const body = new FormData()
  for (const [key, value] of Object.entries(signed.fields)) body.set(key, value)
  body.set('file', file)
  const request = new XMLHttpRequest()
  return new Promise((resolve, reject) => {
    request.upload.addEventListener('progress', ({ loaded, total }) => onProgress(loaded / total))
    request.addEventListener('error', () => reject(new Error('cloudinary: network error')))
    request.addEventListener('load', () => {
      const result = request.response as CloudinaryResponse | null
      if (request.status === 200 && typeof result?.secure_url === 'string') resolve(result.secure_url)
      else reject(new Error(`cloudinary ${request.status}: ${String(result?.error?.message)}`))
    })
    request.open('POST', signed.url)
    request.responseType = 'json'
    request.send(body)
  })
}

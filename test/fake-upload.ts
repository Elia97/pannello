import { vi } from 'vitest'

interface Sent {
  url: string
  body: FormData
  progress: (loaded: number, total: number) => void
  respond: (status: number, response: unknown) => void
  fail: () => void
}

export function fakeUpload(answer?: (sent: Sent) => void): Sent[] {
  const requests: Sent[] = []
  class FakeRequest extends EventTarget {
    upload = new EventTarget()
    status = 0
    response: unknown = null
    responseType = ''
    url = ''

    open(_method: string, url: string) {
      this.url = url
    }

    send(body: FormData) {
      const sent: Sent = {
        url: this.url,
        body,
        progress: (loaded, total) => this.upload.dispatchEvent(Object.assign(new Event('progress'), { loaded, total })),
        respond: (status, response) => {
          Object.assign(this, { status, response })
          this.dispatchEvent(new Event('load'))
        },
        fail: () => this.dispatchEvent(new Event('error')),
      }
      requests.push(sent)
      answer?.(sent)
    }
  }
  vi.stubGlobal('XMLHttpRequest', FakeRequest)
  return requests
}

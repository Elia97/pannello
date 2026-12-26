import { canvasRoot, patchTree, tagFields } from './canvas-document.ts'
import type { FieldErrors } from './validation.ts'

type OnOpen = (page: Document, root: Element) => void

function navigate(frame: HTMLIFrameElement, action: string, values: URLSearchParams): Promise<void> {
  const form = document.createElement('form')
  Object.assign(form, { method: 'POST', action, target: frame.name, hidden: true })
  for (const [name, value] of values) {
    const input = document.createElement('input')
    Object.assign(input, { type: 'hidden', name, value })
    form.append(input)
  }
  document.body.append(form)
  const loaded = new Promise<void>((resolve) => {
    frame.addEventListener('load', () => resolve(), { once: true })
  })
  form.submit()
  form.remove()
  return loaded
}

export class CanvasPage {
  root: Element | undefined
  action: string
  readonly #frame: HTMLIFrameElement
  readonly #onOpen: OnOpen
  #version: Element | undefined
  #opening: Promise<void> | undefined
  #openedWith: string | undefined

  constructor(frame: HTMLIFrameElement, action: string, onOpen: OnOpen) {
    this.#frame = frame
    this.action = action
    this.#onOpen = onOpen
  }

  async send(values: URLSearchParams, signal: AbortSignal): Promise<FieldErrors | undefined> {
    const { action } = this
    const response = await fetch(action, { method: 'POST', body: values, signal })
    if (response.status === 422) return (await response.json()) as FieldErrors
    if (!response.ok) throw new Error(`canvas ${response.status}`)
    const next = canvasRoot(new DOMParser().parseFromString(await response.text(), 'text/html'))
    if (!next) throw new Error('canvas: incomplete page')
    tagFields(next)
    await this.#opening?.catch(() => undefined)
    signal.throwIfAborted()
    if (this.root && this.#version && this.#openedWith === action) this.#update(this.root, this.#version, next)
    else {
      this.#opening = this.#open(action, values, next)
      await this.#opening
    }
    return undefined
  }

  // Gli script inseriti con `importNode` da DOMParser non partono: la prima versione è una navigazione dell'iframe.
  async #open(action: string, values: URLSearchParams, next: Element): Promise<void> {
    await navigate(this.#frame, action, values)
    const page = this.#frame.contentDocument
    const root = canvasRoot(page)
    if (!(page && root)) throw new Error('canvas: the frame did not load')
    tagFields(root)
    this.root = root
    this.#openedWith = action
    this.#version = next
    this.#onOpen(page, root)
  }

  #update(root: Element, previous: Element, next: Element): void {
    this.#version = next
    // I siti nati da vetrina legano gli script su `astro:page-load`, l'evento di <ClientRouter />.
    if (patchTree(root, previous, next)) root.ownerDocument.dispatchEvent(new Event('astro:page-load'))
  }
}

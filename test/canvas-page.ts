import { afterEach, beforeEach, expect, vi } from 'vitest'

import { markFields } from '../src/field-marks.ts'
import { describeObject } from '../src/fields.ts'
import { heroSchema } from './fixtures/sections.ts'

const FORM = `
  <input type="radio" name="panel-view" value="form" checked />
  <input type="radio" name="panel-view" value="preview" />
  <input type="radio" name="panel-device" value="computer" checked />
  <input type="radio" name="panel-device" value="phone" />
  <input type="radio" name="panel-canvas-language" value="/pannello/anteprima" checked />
  <input type="radio" name="panel-canvas-language" value="/pannello/anteprima/en" />
  <form id="panel-form">
    <label for="title">Title</label><input id="title" name="content.title" value="One" />
    <ol><li data-item><details><summary></summary>
      <label for="b0">Button</label><input id="b0" name="content.buttons.0.label" value="Go" />
    </details></li></ol>
  </form>`

const VIEW = `
  <section data-panel-canvas-view data-action="/pannello/anteprima" data-place="Homepage › Hero" data-kind="section">
    <span data-canvas-status></span><p data-canvas-caption></p><p data-canvas-detail></p>
    <div data-canvas-stage>
      <div><iframe name="panel-canvas"></iframe>
        <div data-canvas-focus hidden><span></span></div><div data-canvas-hover hidden><span></span></div></div>
      <p data-canvas-hint></p>
    </div>
  </section>`

interface Screen {
  wide: boolean
  blocked: boolean
  resized: () => void
}

export const screen: Screen = { wide: true, blocked: false, resized: () => undefined }

vi.stubGlobal(
  'ResizeObserver',
  class {
    constructor(callback: () => void) {
      const others = screen.resized
      screen.resized = () => {
        others()
        callback()
      }
    }
    observe() {}
  },
)
vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('72rem') ? screen.wide : !screen.wide }))

export function serve(title: string, label = 'Go', extra = ''): string {
  const values = { title, buttons: [{ label, url: '/x' }] }
  const marked = markFields(describeObject(heroSchema), values) as { title: string; buttons: { label: string }[] }
  return `<body><div data-panel-canvas><h1>${marked.title}</h1><p>${marked.buttons[0]?.label}</p><a href="/y">y</a>${extra}</div><template data-panel-canvas-end></template></body>`
}

export const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector) as T
export const view = () => find('[data-panel-canvas-view]')
export const frame = () => find<HTMLIFrameElement>('iframe')
export const inside = () => frame().contentDocument as Document
export const title = () => find<HTMLInputElement>('[name="content.title"]')
export const part = (name: string) => find(`[data-canvas-${name}]`)
export const answer = vi.fn<(input: unknown, init?: RequestInit) => Promise<Response>>()
export const submitted = vi.fn()

function openFrame(this: HTMLFormElement) {
  submitted(this.target, this.getAttribute('action'), new FormData(this).get('content.title'))
  const page = new DOMParser().parseFromString(serve(String(new FormData(this).get('content.title'))), 'text/html')
  Object.defineProperty(frame(), 'contentDocument', { value: screen.blocked ? null : page, configurable: true })
  for (const element of page.querySelectorAll('h1, p')) {
    element.getBoundingClientRect = () => new DOMRect(0, 40, 100, 20)
    element.scrollIntoView = vi.fn()
  }
  setTimeout(() => frame().dispatchEvent(new Event('load')))
}

const { Canvas } = await import('../src/canvas.ts')

export function open() {
  return new Canvas(view(), find<HTMLFormElement>('#panel-form'), frame())
}

export async function start() {
  const canvas = open()
  await vi.waitFor(() => expect(view().dataset.state).not.toBe('updating'))
  return canvas
}

export async function write(value: string, html: string | Response) {
  answer.mockResolvedValueOnce(html instanceof Response ? html : new Response(html))
  title().value = value
  title().dispatchEvent(new Event('input', { bubbles: true }))
  await vi.waitFor(() => expect(answer).toHaveBeenCalledTimes(2))
  await vi.waitFor(() => expect(view().dataset.state).not.toBe('updating'))
}

export function pointAt(element: Element | null, type: string, target: Element | null = element): boolean {
  inside().elementsFromPoint = () => (element ? [element] : [])
  return (target as Element).dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }))
}

export function setUpCanvas(): void {
  beforeEach(() => {
    Object.assign(screen, { wide: true, blocked: false, resized: () => undefined })
    document.body.innerHTML = FORM + VIEW
    for (const [name, value] of [
      ['clientWidth', 640],
      ['clientHeight', 600],
    ] as const)
      Object.defineProperty(part('stage'), name, { value, configurable: true })
    answer.mockReset().mockImplementation(async () => new Response(serve('One')))
    submitted.mockReset()
    vi.stubGlobal('fetch', answer)
    vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(openFrame)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })
}

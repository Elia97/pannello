import { elementOf, fieldAt, fieldOf } from './canvas-document.ts'
import { checkedValue, formValues, showForm } from './canvas-form.ts'
import { controlOf, fieldLabel, placeMark } from './canvas-marks.ts'
import { CanvasPage } from './canvas-page.ts'
import { DEVICES, deviceOf, fitFrame } from './canvas-stage.ts'
import { openAround } from './details.ts'
import { messages } from './messages.ts'
import type { FieldErrors } from './validation.ts'

type State = 'updating' | 'ready' | 'waiting' | 'failed'

const TYPING_PAUSE_MS = 300
// La soglia delle `@media` di panel-canvas.astro: sotto, modulo e anteprima sono due schede.
const SIDE_BY_SIDE = '(min-width: 72rem)'
const TOUCH = '(hover: none)'

function lowerFirst(sentence: string): string {
  return sentence.charAt(0).toLowerCase() + sentence.slice(1)
}

export class Canvas {
  readonly #view: HTMLElement
  readonly #form: HTMLFormElement
  readonly #frame: HTMLIFrameElement
  readonly #page: CanvasPage
  #sent = ''
  #request: AbortController | undefined
  #timer: ReturnType<typeof setTimeout> | undefined
  #scale = 1
  #focused: string | undefined
  #wrong: string | undefined
  #hovered: Element | undefined

  constructor(view: HTMLElement, form: HTMLFormElement, frame: HTMLIFrameElement) {
    this.#view = view
    this.#form = form
    this.#frame = frame
    this.#page = new CanvasPage(frame, view.dataset.action ?? '', (page, root) => this.#onOpen(page, root))
    for (const type of ['input', 'change', 'click']) document.addEventListener(type, (event) => this.#onEdit(event))
    form.addEventListener('focusin', (event) => this.#onFocus(event.target))
    form.addEventListener('invalid', () => showForm(), true)
    new ResizeObserver(() => this.layout()).observe(this.#part('stage'))
    if (form.contains(document.activeElement)) this.#onFocus(document.activeElement)
    void this.update()
  }

  #part(name: string): HTMLElement {
    return this.#view.querySelector(`[data-canvas-${name}]`) as HTMLElement
  }

  #setState(state: State): void {
    this.#view.dataset.state = state
    this.#part('status').textContent = messages.canvasStates[state]
  }

  #onEdit({ target }: Event): void {
    const name = target instanceof HTMLInputElement ? target.name : ''
    if (name === 'panel-view' || name === 'panel-device') {
      this.layout()
      this.#reveal()
      if (checkedValue('panel-view') === 'form') this.#returnToForm()
    } else if (name === 'panel-canvas-language') {
      void this.update()
    } else if (target instanceof Node && this.#form.contains(target)) {
      clearTimeout(this.#timer)
      this.#timer = setTimeout(() => void this.update(), TYPING_PAUSE_MS)
    }
  }

  // La scheda Anteprima di panel-canvas.astro nasconde il modulo, e il browser ne perde lo scorrimento.
  #returnToForm(): void {
    if (matchMedia(SIDE_BY_SIDE).matches || !this.#focused) return
    controlOf(this.#form, this.#focused)?.scrollIntoView({ block: 'center' })
  }

  async update(): Promise<void> {
    const values = formValues(this.#form)
    this.#page.action = checkedValue('panel-canvas-language') ?? this.#page.action
    const sent = `${this.#page.action}?${values}`
    if (sent === this.#sent) return
    this.#sent = sent
    this.#request?.abort()
    const request = new AbortController()
    this.#request = request
    this.#setState('updating')
    try {
      const errors = await this.#page.send(values, request.signal)
      if (request.signal.aborted) return
      if (errors) this.#wait(errors)
      else this.#ready()
    } catch (error) {
      if (!request.signal.aborted) this.#fail(error)
    }
  }

  #fail(error: unknown): void {
    console.error('[panel:canvas]', error)
    this.#sent = ''
    this.#setState('failed')
  }

  #wait(errors: FieldErrors): void {
    const [name = '', message = ''] = Object.entries(errors)[0] ?? []
    this.#wrong = name
    const label = fieldLabel(this.#form, name)
    const error = label ? `«${label}»: ${lowerFirst(message)}` : message
    this.#part('detail').textContent = messages.canvasWaiting(error, this.#page.root !== undefined)
    this.#setState('waiting')
    this.layout()
  }

  #ready(): void {
    this.#wrong = undefined
    this.#setState('ready')
    this.layout()
  }

  #onOpen(page: Document, root: Element): void {
    this.#view.dataset.shown = ''
    this.#hovered = undefined
    this.#listen(page)
    new ResizeObserver(() => this.layout()).observe(root)
    this.layout()
    this.#reveal()
  }

  #listen(page: Document): void {
    page.addEventListener('click', (event) => this.#onClick(event, page), true)
    page.addEventListener('submit', (event) => event.preventDefault(), true)
    page.addEventListener('mousemove', ({ clientX, clientY }) => this.#hover(fieldAt(page, clientX, clientY)))
    page.documentElement.addEventListener('mouseleave', () => this.#hover(undefined))
    page.addEventListener('scroll', () => this.#mark(), true)
  }

  #hover(element: Element | undefined): void {
    this.#hovered = element
    const body = this.#frame.contentDocument?.body
    if (body) body.style.cursor = element ? 'pointer' : ''
    this.#mark()
  }

  #onClick(event: MouseEvent, page: Document): void {
    const name = fieldOf(fieldAt(page, event.clientX, event.clientY))
    if (name === undefined) {
      if ((event.target as Element).closest('a')) event.preventDefault()
      return
    }
    event.preventDefault()
    event.stopPropagation()
    const control = controlOf(this.#form, name)
    if (!control) return
    showForm()
    openAround(control)
    control.focus()
    control.scrollIntoView({ block: 'center' })
  }

  #onFocus(target: EventTarget | null): void {
    this.#focused = (target as HTMLInputElement | null)?.name
    this.#mark()
    this.#reveal()
  }

  #reveal(): void {
    const element = this.#page.root && this.#focused ? elementOf(this.#page.root, this.#focused) : undefined
    element?.scrollIntoView({ block: 'center', inline: 'center' })
  }

  layout(): void {
    const stage = this.#part('stage')
    const gap = Number.parseFloat(getComputedStyle(stage).rowGap) || 0
    const room = { width: stage.clientWidth, height: stage.clientHeight - this.#part('hint').offsetHeight - gap }
    if (room.width <= 0 || room.height <= 0) return
    const device = deviceOf(checkedValue('panel-device'))
    const size = matchMedia(SIDE_BY_SIDE).matches ? DEVICES[device] : room
    this.#scale = fitFrame(this.#frame, this.#page.root, size, room)
    const { place = '', kind } = this.#view.dataset
    this.#part('caption').textContent = messages.canvasCaption(place, kind, device, Math.round(this.#scale * 100))
    this.#mark()
  }

  #mark(): void {
    const element = this.#markFocus(this.#wrong ?? this.#focused)
    const hovered = this.#hovered?.isConnected && this.#hovered !== element ? this.#hovered : undefined
    placeMark(this.#part('hover'), hovered, fieldLabel(this.#form, fieldOf(hovered) ?? ''), this.#scale)
  }

  #markFocus(name = ''): Element | undefined {
    const element = this.#page.root && elementOf(this.#page.root, name)
    const label = fieldLabel(this.#form, name)
    placeMark(this.#part('focus'), element, matchMedia(TOUCH).matches ? messages.canvasTap(label) : label, this.#scale)
    return element
  }
}

const view = document.querySelector<HTMLElement>('[data-panel-canvas-view]')
const form = document.querySelector<HTMLFormElement>('#panel-form')
const frame = view?.querySelector('iframe')
if (view && form && frame) new Canvas(view, form, frame)

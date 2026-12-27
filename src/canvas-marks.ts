import { messages } from './messages.ts'

const LABEL_HEIGHT = 24

function text(element: Element | null | undefined): string {
  return (element?.textContent ?? '').replace(messages.optional, '').trim()
}

export function controlOf(form: HTMLFormElement, name: string): HTMLElement | null {
  const escaped = CSS.escape(name)
  return form.querySelector<HTMLElement>(`[name="${escaped}"], [data-list="${escaped}"]`)
}

function placeOf(control: Element): string {
  const parent = control.parentElement?.closest('[data-item], .panel-group:not([data-list])')
  if (!parent) return ''
  if (!parent.matches('[data-item]')) return text(parent.querySelector(':scope > legend'))
  return messages.canvasItem([...(parent.parentElement?.children ?? [])].indexOf(parent) + 1)
}

function itemLabel(form: HTMLFormElement, name: string): string {
  const [, list = '', index] = /^(.+)\.(\d+)$/.exec(name) ?? []
  const legend = controlOf(form, list)?.querySelector(':scope > legend')
  return legend ? `${messages.canvasItem(Number(index) + 1)} · ${text(legend)}` : ''
}

export function fieldLabel(form: HTMLFormElement, name: string): string {
  const control = controlOf(form, name)
  if (!control) return itemLabel(form, name)
  const label = control.id ? form.querySelector(`label[for="${CSS.escape(control.id)}"]`) : null
  return [text(label ?? control.closest('fieldset')?.querySelector(':scope > legend')), placeOf(control)]
    .filter(Boolean)
    .join(' · ')
}

export function placeMark(mark: HTMLElement, element: Element | undefined, label: string, scale: number): void {
  mark.hidden = element === undefined
  if (!element) return
  const { left, top, width, height } = element.getBoundingClientRect()
  Object.assign(mark.style, {
    left: `${left * scale}px`,
    top: `${top * scale}px`,
    width: `${width * scale}px`,
    height: `${height * scale}px`,
  })
  mark.toggleAttribute('data-below', top * scale < LABEL_HEIGHT)
  const caption = mark.querySelector('span')
  if (caption) caption.textContent = label
}

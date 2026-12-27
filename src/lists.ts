import { openAround } from './details.ts'
import { messages } from './messages.ts'
import { announce } from './status.ts'
import { templateOf } from './templates.ts'

const ITEMS = ':scope > ol > [data-item]'
const NAMED = '[name], [id], [for], [aria-describedby], [data-list]'

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function replaceIn(element: Element, attributes: readonly string[], pattern: RegExp, replacement: string): void {
  for (const attribute of attributes) {
    const value = element.getAttribute(attribute)
    if (value) element.setAttribute(attribute, value.replace(pattern, replacement))
  }
}

function renameIn(root: ParentNode, index: number, name: string): void {
  const dashedName = name.replaceAll('.', '-')
  const dotted = new RegExp(`^${escapeRegExp(name)}\\.(?:\\d+|__i__)\\.`)
  const dashed = new RegExp(`(^| )${escapeRegExp(dashedName)}-(?:\\d+|__i__)-`, 'g')
  for (const element of root.querySelectorAll(NAMED)) {
    replaceIn(element, ['name', 'data-list'], dotted, `${name}.${index}.`)
    replaceIn(element, ['id', 'for', 'aria-describedby'], dashed, `$1${dashedName}-${index}-`)
  }
  for (const template of root.querySelectorAll('template')) renameIn(template.content, index, name)
}

function textsIn(item: Element, name: string, keys = ''): string[] {
  return keys.split(' ').flatMap((key) => {
    const control = item.querySelector<HTMLInputElement>(`[name="${name}.${key}"]`)
    if (control?.dataset.typeChoice === undefined) return control?.value.trim() ?? ''
    const union = control.closest('[data-union]')
    const inside = union ? templateOf(union, control.value)?.dataset.title : undefined
    return textsIn(item, control.name.slice(0, control.name.lastIndexOf('.')), inside)
  })
}

function retitle(list: HTMLElement, item: HTMLElement, index: number): void {
  const title = item.querySelector(':scope > details > summary > [data-item-title]')
  if (!title) return
  const texts = textsIn(item, `${list.dataset.list}.${index}`, item.dataset.title)
  title.textContent = messages.itemTitle(index + 1, texts.find(Boolean) ?? '', item.dataset.typeName)
}

function moveButton(item: Element, direction: '-1' | '1'): HTMLButtonElement | null {
  return item.querySelector(`:scope > [data-item-actions] > [data-move="${direction}"]`)
}

function limitMoves(item: Element, first: boolean, last: boolean): void {
  const up = moveButton(item, '-1')
  const down = moveButton(item, '1')
  if (up) up.disabled = first
  if (down) down.disabled = last
}

function typeChoice(list: HTMLElement): HTMLSelectElement | null {
  return list.querySelector(':scope > * > [data-add-type]')
}

function limitAdd(list: HTMLElement, count: number): void {
  const full = count >= Number(list.dataset.max ?? Number.POSITIVE_INFINITY)
  const reason = list.querySelector<HTMLElement>(':scope > * > [data-full]')
  for (const control of [typeChoice(list), list.querySelector<HTMLButtonElement>(':scope > * > [data-add]')])
    if (control) control.disabled = full
  if (reason) reason.hidden = !full
}

export function renumber(list: HTMLElement): void {
  const items = [...list.querySelectorAll<HTMLElement>(ITEMS)]
  // Mentre i nomi si scambiano, un radio scelto che entra nel gruppo di un altro ne spegne la scelta.
  const chosen = [...list.querySelectorAll<HTMLInputElement>('input[type="radio"]')].filter((radio) => radio.checked)
  items.forEach((item, index) => {
    renameIn(item, index, list.dataset.list ?? '')
    retitle(list, item, index)
    limitMoves(item, index === 0, index === items.length - 1)
  })
  for (const radio of chosen) radio.checked = true
  limitAdd(list, items.length)
}

function focusItem(item: Element | null): void {
  item?.querySelector<HTMLElement>(':scope > details > summary')?.focus()
}

function addItem(list: HTMLElement, items: HTMLOListElement): void {
  const template = templateOf(list, typeChoice(list)?.value)
  if (!template) return
  items.append(template.content.cloneNode(true))
  renumber(list)
  focusItem(items.lastElementChild)
  announce(messages.itemAdded)
}

function removeItem(list: HTMLElement, item: Element): void {
  const neighbour = item.nextElementSibling ?? item.previousElementSibling
  item.remove()
  renumber(list)
  if (neighbour) focusItem(neighbour)
  else list.querySelector<HTMLElement>(':scope > * > [data-add]')?.focus()
  announce(messages.itemRemoved)
}

function moveItem(list: HTMLElement, items: HTMLOListElement, item: Element, button: HTMLButtonElement): void {
  const up = button.dataset.move === '-1'
  const sibling = up ? item.previousElementSibling : item.nextElementSibling
  if (!sibling) return
  items.insertBefore(up ? item : sibling, up ? sibling : item)
  renumber(list)
  const target = button.disabled ? moveButton(item, up ? '1' : '-1') : button
  target?.focus()
  announce(up ? messages.itemMovedUp : messages.itemMovedDown)
}

export function onClick(event: Event): void {
  const button = event.target instanceof Element ? event.target.closest('button') : null
  const list = button?.closest<HTMLElement>('[data-list]')
  const items = list?.querySelector<HTMLOListElement>(':scope > ol')
  if (!button || !list || !items) return
  const item = button.closest('[data-item]')
  if (button.dataset.add !== undefined) addItem(list, items)
  else if (button.dataset.remove !== undefined && item) removeItem(list, item)
  else if (button.dataset.move && item) moveItem(list, items, item, button)
}

export function retitleAround(element: Element): void {
  const item = element.closest<HTMLElement>('[data-item]')
  const list = item?.closest<HTMLElement>('[data-list]')
  if (item && list) retitle(list, item, [...list.querySelectorAll(ITEMS)].indexOf(item))
}

export function onInput(event: Event): void {
  if (event.target instanceof Element) retitleAround(event.target)
}

// Un campo dentro un <details> chiuso non può prendere il fuoco, e il browser ferma l'invio senza dirlo.
export function onInvalid(event: Event): void {
  if (event.target instanceof Element) openAround(event.target)
}

document.addEventListener('click', onClick)
document.addEventListener('input', onInput)
document.addEventListener('invalid', onInvalid, true)
for (const list of document.querySelectorAll<HTMLElement>('[data-list]')) renumber(list)

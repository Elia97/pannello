import { messages } from './messages.ts'

const ITEMS = ':scope > ol > [data-item]'

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function renameItem(item: Element, index: number, name: string): void {
  const dashedName = name.replaceAll('.', '-')
  const dotted = new RegExp(`^${escapeRegExp(name)}\\.(?:\\d+|__i__)\\.`)
  const dashed = new RegExp(`^${escapeRegExp(dashedName)}-(?:\\d+|__i__)-`)
  for (const element of item.querySelectorAll('[name], [id], [for], [aria-describedby]')) {
    const named = element.getAttribute('name')
    if (named) element.setAttribute('name', named.replace(dotted, `${name}.${index}.`))
    for (const attribute of ['id', 'for', 'aria-describedby']) {
      const value = element.getAttribute(attribute)
      if (value) element.setAttribute(attribute, value.replace(dashed, `${dashedName}-${index}-`))
    }
  }
}

export function renumber(list: HTMLElement): void {
  const name = list.dataset.list ?? ''
  list.querySelectorAll(ITEMS).forEach((item, index) => {
    renameItem(item, index, name)
  })
  const max = Number(list.dataset.max ?? Number.POSITIVE_INFINITY)
  const add = list.querySelector<HTMLButtonElement>(':scope > [data-add]')
  if (add) add.disabled = list.querySelectorAll(ITEMS).length >= max
}

function announce(message: string): void {
  const status = document.querySelector('[data-panel-status]')
  if (status) status.textContent = message
}

function addItem(list: HTMLElement, items: HTMLOListElement): void {
  const template = list.querySelector<HTMLTemplateElement>(':scope > template')
  if (template) items.append(template.content.cloneNode(true))
  announce(messages.itemAdded)
}

function moveItem(button: HTMLButtonElement, item: Element, items: HTMLOListElement): void {
  const up = button.dataset.move === '-1'
  const sibling = up ? item.previousElementSibling : item.nextElementSibling
  if (!sibling) return
  items.insertBefore(up ? item : sibling, up ? sibling : item)
  button.focus()
  announce(up ? messages.itemMovedUp : messages.itemMovedDown)
}

export function onClick(event: Event): void {
  const button = event.target
  if (!(button instanceof HTMLButtonElement)) return
  const list = button.closest<HTMLElement>('[data-list]')
  const items = list?.querySelector<HTMLOListElement>(':scope > ol')
  const item = button.closest('[data-item]')
  if (!list || !items) return
  if (button.dataset.add !== undefined) addItem(list, items)
  else if (button.dataset.remove !== undefined && item) {
    item.remove()
    announce(messages.itemRemoved)
  } else if (button.dataset.move && item) moveItem(button, item, items)
  renumber(list)
}

document.addEventListener('click', onClick)
for (const list of document.querySelectorAll<HTMLElement>('[data-list]')) renumber(list)

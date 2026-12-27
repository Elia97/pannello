import { BODY_END, BODY_FIELD, BODY_START, readMarks } from './field-marks.ts'

export const FIELD = 'data-panel-field'

// [HARD] I nodi dell'iframe hanno un altro `window`: `instanceof Element` su di loro è sempre falso.
function isElement(node: Node | null): node is Element {
  return node?.nodeType === Node.ELEMENT_NODE
}

export function canvasRoot(page: Document | null): Element | null {
  return page?.querySelector('[data-panel-canvas-end]') ? page.querySelector('[data-panel-canvas]') : null
}

function nodesOf(root: Element, type: number): Node[] {
  const walker = root.ownerDocument.createTreeWalker(root, type)
  const nodes: Node[] = []
  while (walker.nextNode()) nodes.push(walker.currentNode)
  return nodes
}

function addFields(element: Element | null, names: string[]): void {
  if (!element || names.length === 0) return
  const known = element.getAttribute(FIELD)?.split(' ') ?? []
  element.setAttribute(FIELD, [...new Set([...known, ...names])].join(' '))
}

function tagBody(start: Node): void {
  let node = start.nextSibling
  while (node && node.nodeValue !== BODY_END) {
    if (isElement(node)) addFields(node, [BODY_FIELD])
    node = node.nextSibling
  }
}

export function tagFields(root: Element): void {
  for (const node of nodesOf(root, NodeFilter.SHOW_TEXT)) {
    const { text, names } = readMarks(node.nodeValue ?? '')
    if (names.length === 0) continue
    node.nodeValue = text
    addFields(node.parentElement, names)
  }
  for (const node of nodesOf(root, NodeFilter.SHOW_COMMENT)) if (node.nodeValue === BODY_START) tagBody(node)
  for (const element of root.querySelectorAll('*')) {
    for (const { name, value } of [...element.attributes]) {
      const { text, names } = readMarks(value)
      if (names.length > 0) element.setAttribute(name, text)
    }
  }
}

function attributesOf(element: Element): string[] {
  return element.getAttributeNames().filter((name) => !['class', 'style', FIELD].includes(name))
}

function sharesClass(first: Element, second: Element): boolean {
  return [...second.classList].some((token) => first.classList.contains(token))
}

function resembles(live: Element, previous: Element): boolean {
  return sharesClass(live, previous) || attributesOf(previous).some((name) => live.hasAttribute(name))
}

// Il pin di GSAP mette un elemento dentro un `div` suo, che ne prende il posto fra i fratelli.
function isWrapper(live: Element, previous: Element): boolean {
  return !resembles(live, previous) && [...live.children].some((child) => resembles(child, previous))
}

function isSameKind(previous: Element, next: Element): boolean {
  if (attributesOf(previous).sort().join() !== attributesOf(next).sort().join()) return false
  return sharesClass(previous, next) || previous.classList.length + next.classList.length === 0
}

// Un <video> non rilegge i <source> che cambiano, e un indirizzo in `data-*` lo porta in `src` uno script del sito.
function videoAddresses(element: Element): string {
  const elements = element.nodeName === 'VIDEO' ? [element, ...element.querySelectorAll('source')] : []
  const attributes = elements.flatMap((source) => [...source.attributes])
  return attributes.flatMap(({ name, value }) => (name.endsWith('src') ? [value] : [])).join(' ')
}

function mustRemake(live: Element, previous: Element, next: Element): boolean {
  if (isWrapper(live, previous) || !isSameKind(previous, next)) return true
  return videoAddresses(previous) !== videoAddresses(next)
}

function sameChildren(first: Node, second: Node): boolean {
  if (first.childNodes.length !== second.childNodes.length) return false
  return [...first.childNodes].every((node, index) => node.nodeName === second.childNodes[index]?.nodeName)
}

function patchClasses(live: Element, previous: Element, next: Element): void {
  live.classList.remove(...previous.classList)
  live.classList.add(...next.classList)
}

function patchAttributes(live: Element, previous: Element, next: Element): void {
  for (const { name } of [...previous.attributes]) if (!next.hasAttribute(name)) live.removeAttribute(name)
  for (const { name, value } of [...next.attributes]) {
    if (previous.getAttribute(name) === value) continue
    if (name === 'class') patchClasses(live, previous, next)
    else live.setAttribute(name, value)
  }
}

export function patchTree(live: Node, previous: Node, next: Node): boolean {
  if (previous.isEqualNode(next)) return false
  if (!(isElement(live) && isElement(previous) && isElement(next))) {
    live.nodeValue = next.nodeValue
    return false
  }
  if (mustRemake(live, previous, next)) {
    live.replaceWith(live.ownerDocument.importNode(next, true))
    return true
  }
  patchAttributes(live, previous, next)
  if (!(sameChildren(live, previous) && sameChildren(previous, next))) {
    live.replaceChildren(...[...next.childNodes].map((node) => live.ownerDocument.importNode(node, true)))
    return next.childElementCount > 0
  }
  let added = false
  for (const [index, node] of [...live.childNodes].entries()) {
    const [before, after] = [previous.childNodes[index], next.childNodes[index]]
    if (before && after && patchTree(node, before, after)) added = true
  }
  return added
}

function isShown(element: Element): boolean {
  const { width, height } = element.getBoundingClientRect()
  return width > 0 && height > 0
}

export function elementOf(root: Element, name: string): Element | undefined {
  return [...root.querySelectorAll(`[${FIELD}~="${CSS.escape(name)}"]`)].find(isShown)
}

export function fieldAt(page: Document, x: number, y: number): Element | undefined {
  return page.elementsFromPoint(x, y).find((element) => element.hasAttribute(FIELD))
}

export function fieldOf(element: Element | undefined): string | undefined {
  return element?.getAttribute(FIELD)?.split(' ')[0]
}

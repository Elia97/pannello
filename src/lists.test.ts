// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'

const ITEM = (index: number | string, label: string) => `
  <li data-item>
    <label for="content-buttons-${index}-label">Label</label>
    <input id="content-buttons-${index}-label" name="content.buttons.${index}.label" value="${label}" />
    <button type="button" data-move="-1">up</button>
    <button type="button" data-move="1">down</button>
    <button type="button" data-remove>remove</button>
  </li>`

function render(count: number, max = 3): HTMLElement {
  document.body.innerHTML = `
    <p data-panel-status></p>
    <fieldset data-list="content.buttons" data-max="${max}">
      <ol>${Array.from({ length: count }, (_, index) => ITEM(index, `B${index}`)).join('')}</ol>
      <template>${ITEM('__i__', '')}</template>
      <button type="button" data-add>add</button>
    </fieldset>
    <button type="button" id="outside">outside</button>`
  return document.querySelector('[data-list]') as HTMLElement
}

const names = () => [...document.querySelectorAll('ol input')].map((input) => input.getAttribute('name'))
const values = () => [...document.querySelectorAll<HTMLInputElement>('ol input')].map((input) => input.value)
const status = () => document.querySelector('[data-panel-status]')?.textContent
const click = (selector: string, index = 0) => document.querySelectorAll<HTMLElement>(selector)[index]?.click()

const { onClick, renumber } = await import('./lists.ts')

beforeEach(() => {
  document.body.innerHTML = ''
})

describe('le liste del pannello', () => {
  it('aggiunge in fondo con i nomi rinumerati, fino al massimo', () => {
    render(2)
    click('[data-add]')
    expect(names()).toEqual(['content.buttons.0.label', 'content.buttons.1.label', 'content.buttons.2.label'])
    expect(document.querySelector('label[for="content-buttons-2-label"]')).not.toBeNull()
    expect(document.querySelector<HTMLButtonElement>('[data-add]')?.disabled).toBe(true)
    expect(status()).toBe('Elemento aggiunto in fondo alla lista.')
  })

  it('toglie un elemento e riapre l’aggiunta', () => {
    render(3)
    click('[data-remove]', 0)
    expect(values()).toEqual(['B1', 'B2'])
    expect(names()).toEqual(['content.buttons.0.label', 'content.buttons.1.label'])
    expect(document.querySelector<HTMLButtonElement>('[data-add]')?.disabled).toBe(false)
    expect(status()).toBe('Elemento tolto.')
  })

  it('sposta su e giù, e non oltre i bordi', () => {
    render(3)
    click('[data-move="-1"]', 1)
    expect(values()).toEqual(['B1', 'B0', 'B2'])
    expect(status()).toBe('Elemento spostato su.')
    click('[data-move="1"]', 1)
    expect(values()).toEqual(['B1', 'B2', 'B0'])
    expect(status()).toBe('Elemento spostato giù.')
    click('[data-move="-1"]', 0)
    click('[data-move="1"]', 2)
    expect(values()).toEqual(['B1', 'B2', 'B0'])
  })

  it('ignora i clic fuori da una lista e funziona senza modello né stato', () => {
    const list = render(1, Number.NaN)
    click('#outside')
    onClick(new Event('click'))
    list.querySelector('template')?.remove()
    document.querySelector('[data-panel-status]')?.remove()
    click('[data-add]')
    expect(values()).toEqual(['B0'])
    delete list.dataset.list
    delete list.dataset.max
    list.querySelector('[data-add]')?.remove()
    renumber(list)
    expect(names()).toEqual(['content.buttons.0.label'])
  })
})

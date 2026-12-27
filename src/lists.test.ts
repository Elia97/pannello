// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'

const ACTIONS = `
  <div data-item-actions>
    <button type="button" data-move="-1"><svg></svg></button>
    <button type="button" data-move="1"><svg></svg></button>
    <button type="button" data-remove><svg></svg></button>
  </div>`

const ITEM = (index: number | string, label: string) => `
  <li data-item data-title="label">
    <details>
      <summary><span data-item-title></span></summary>
      <label for="content-buttons-${index}-label">Label</label>
      <input id="content-buttons-${index}-label" name="content.buttons.${index}.label" value="${label}"
        aria-describedby="content-buttons-${index}-label-hint content-buttons-${index}-label-error" required />
      <input type="radio" name="content.buttons.${index}.align" value="start" ${index === 0 ? 'checked' : ''} />
      <input type="radio" name="content.buttons.${index}.align" value="end" ${index === 1 ? 'checked' : ''} />
      <fieldset data-list="content.buttons.${index}.notes">
        <ol></ol>
        <template><li data-item><input name="content.buttons.${index}.notes.__i__.value" /></li></template>
        <div><button type="button" data-add class="add-note">add</button></div>
      </fieldset>
    </details>
    ${ACTIONS}
  </li>`

function render(count: number, max = 3): HTMLElement {
  document.body.innerHTML = `
    <p data-panel-live></p>
    <fieldset id="list" data-list="content.buttons" data-max="${max}">
      <ol>${Array.from({ length: count }, (_, index) => ITEM(index, `B${index}`)).join('')}</ol>
      <template>${ITEM('__i__', '')}</template>
      <div><button type="button" data-add id="add">add</button><p data-full hidden>full</p></div>
    </fieldset>
    <button type="button" id="outside">outside</button>`
  const list = document.querySelector('#list') as HTMLElement
  renumber(list)
  return list
}

const all = <T extends Element>(selector: string) => [...document.querySelectorAll<T>(selector)]
const labels = () => all<HTMLInputElement>('ol input[name$=".label"]')
const names = () => labels().map((input) => input.name)
const values = () => labels().map((input) => input.value)
const titles = () => all('[data-item-title]').map((title) => title.textContent)
const status = () => document.querySelector('[data-panel-live]')?.textContent
const click = (selector: string, index = 0) =>
  all(selector)[index]?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
const add = () => document.querySelector('#add') as HTMLButtonElement
const disabled = (direction: string) =>
  all<HTMLButtonElement>(`[data-move="${direction}"]`).map((button) => button.disabled)

const { onClick, onInput, onInvalid, renumber } = await import('./lists.ts')

beforeEach(() => {
  document.body.innerHTML = ''
})

describe('aggiungere e togliere', () => {
  it('aggiunge in fondo con i nomi rinumerati, fino al massimo, e dice perché si ferma', () => {
    render(2)
    click('#add')
    expect(names()).toEqual(['content.buttons.0.label', 'content.buttons.1.label', 'content.buttons.2.label'])
    expect(document.querySelector('label[for="content-buttons-2-label"]')).not.toBeNull()
    expect(labels()[2]?.getAttribute('aria-describedby')).toBe(
      'content-buttons-2-label-hint content-buttons-2-label-error',
    )
    expect(titles()).toEqual(['1 · B0', '2 · B1', 'Elemento 3'])
    expect(document.activeElement).toBe(all('summary')[2])
    expect([add().disabled, document.querySelector<HTMLElement>('[data-full]')?.hidden]).toEqual([true, false])
    expect(status()).toBe('Elemento aggiunto in fondo alla lista.')
  })

  it('toglie un elemento, riapre l’aggiunta e porta il fuoco a quello accanto', () => {
    render(3)
    click('[data-remove] svg', 0)
    expect(values()).toEqual(['B1', 'B2'])
    expect(names()).toEqual(['content.buttons.0.label', 'content.buttons.1.label'])
    expect(add().disabled).toBe(false)
    expect(document.activeElement).toBe(all('summary')[0])
    expect(status()).toBe('Elemento tolto.')
    click('[data-remove]', 1)
    click('[data-remove]', 0)
    expect(document.activeElement).toBe(add())
  })
})

describe('spostare', () => {
  it('sposta su e giù, e spegne i pulsanti ai bordi', () => {
    render(3)
    expect([disabled('-1'), disabled('1')]).toEqual([
      [true, false, false],
      [false, false, true],
    ])
    click('[data-move="-1"]', 1)
    expect(values()).toEqual(['B1', 'B0', 'B2'])
    expect(titles()).toEqual(['1 · B1', '2 · B0', '3 · B2'])
    expect(status()).toBe('Elemento spostato su.')
    expect(document.activeElement).toBe(all('[data-move="1"]')[0])
    click('[data-move="1"]', 0)
    expect(values()).toEqual(['B0', 'B1', 'B2'])
    expect(status()).toBe('Elemento spostato giù.')
    expect(document.activeElement).toBe(all('[data-move="1"]')[1])
  })

  it('ogni elemento tiene la sua scelta', () => {
    render(2)
    click('[data-move="1"]', 0)
    expect(all<HTMLInputElement>('ol input:checked').map((radio) => [radio.name, radio.value])).toEqual([
      ['content.buttons.0.align', 'end'],
      ['content.buttons.1.align', 'start'],
    ])
  })

  it('senza un vicino non sposta niente', () => {
    render(1)
    const button = document.querySelector('[data-move="1"]') as HTMLButtonElement
    button.disabled = false
    button.click()
    expect([values(), status()]).toEqual([['B0'], ''])
  })
})

describe('una lista dentro un elemento', () => {
  it('segue il numero dell’elemento, anche per ciò che si aggiunge dopo', () => {
    render(2)
    click('[data-move="1"]', 0)
    click('ol .add-note', 0)
    click('#add')
    click('ol .add-note', 2)
    expect(all<HTMLInputElement>('ol input[name$=".value"]').map((input) => input.name)).toEqual([
      'content.buttons.0.notes.0.value',
      'content.buttons.2.notes.0.value',
    ])
  })
})

describe('mentre si scrive e si salva', () => {
  it('il titolo in testa segue il campo', () => {
    render(2)
    const [, second] = labels()
    if (second) second.value = ' Changed '
    second?.dispatchEvent(new Event('input', { bubbles: true }))
    expect(titles()).toEqual(['1 · B0', '2 · Changed'])
    onInput(new Event('input'))
  })

  it('un campo non valido apre gli elementi che lo contengono', () => {
    render(2)
    labels()[1]?.dispatchEvent(new Event('invalid'))
    expect(all<HTMLDetailsElement>('details').map((details) => details.open)).toEqual([false, true])
    onInvalid(new Event('invalid'))
  })
})

describe('una lista di blocchi', () => {
  const BLOCK = (type: string, name: string, index: number | string, field: string) => `
    <li data-item data-title="title ${field}" data-type-name="${name}">
      <details><summary><span data-item-title></span></summary>
        <input type="hidden" name="content.blocks.${index}.type" value="${type}" />
        <input name="content.blocks.${index}.title" /><input name="content.blocks.${index}.${field}" />
      </details>
      ${ACTIONS}
    </li>`

  function renderBlocks(): void {
    document.body.innerHTML = `
      <fieldset data-list="content.blocks" data-max="2">
        <ol>${BLOCK('hero', 'Hero', 0, 'heading')}</ol>
        <template data-type="hero">${BLOCK('hero', 'Hero', '__i__', 'heading')}</template>
        <template data-type="gallery">${BLOCK('gallery', 'Gallery', '__i__', 'caption')}</template>
        <div>
          <select data-add-type><option value="hero">Hero</option><option value="gallery">Gallery</option></select>
          <button type="button" data-add>add</button>
        </div>
      </fieldset>`
    renumber(document.querySelector('fieldset') as HTMLElement)
  }

  const choice = () => document.querySelector('[data-add-type]') as HTMLSelectElement
  const types = () => all<HTMLInputElement>('ol input[type="hidden"]').map(({ name, value }) => [name, value])

  it('aggiunge un elemento del tipo scelto, e al massimo spegne anche il menu', () => {
    renderBlocks()
    expect([titles(), choice().disabled]).toEqual([['1 · Hero'], false])
    choice().value = 'gallery'
    click('[data-add]')
    expect(types()).toEqual([
      ['content.blocks.0.type', 'hero'],
      ['content.blocks.1.type', 'gallery'],
    ])
    expect([titles(), choice().disabled]).toEqual([['1 · Hero', '2 · Gallery'], true])
  })

  it('in testa porta il tipo e il primo testo scritto, anche dopo uno spostamento', () => {
    renderBlocks()
    choice().value = 'gallery'
    click('[data-add]')
    const write = (name: string, value: string) => {
      const input = document.querySelector(`[name="content.blocks.${name}"]`) as HTMLInputElement
      input.value = value
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
    write('1.caption', 'At the fair')
    expect(titles()).toEqual(['1 · Hero', '2 · Gallery · At the fair'])
    write('1.title', 'Photos')
    click('[data-move="-1"]', 1)
    expect(titles()).toEqual(['1 · Gallery · Photos', '2 · Hero'])
  })
})

describe('i casi senza niente da fare', () => {
  it('ignora i clic fuori da una lista e funziona senza modello, pulsanti né nome', () => {
    const list = render(1, Number.NaN)
    click('#outside')
    onClick(new Event('click'))
    list.querySelector(':scope > template')?.remove()
    click('#add')
    expect(values()).toEqual(['B0'])
    delete list.dataset.list
    delete list.dataset.max
    list.querySelector('[data-item]')?.removeAttribute('data-title')
    list.querySelector(':scope > div')?.remove()
    list.querySelector('[data-item-actions]')?.remove()
    renumber(list)
    expect(titles()).toEqual(['Elemento 1'])
    expect(names()).toEqual(['content.buttons.0.label'])
  })
})

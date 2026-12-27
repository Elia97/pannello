// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'

const { onChange } = await import('./type-switch.ts')

const FIELD = (name: string, value = '') => `<input name="content.cover.${name}" value="${value}" />`

beforeEach(() => {
  document.body.innerHTML = `
    <div data-union>
      <div><select data-type-choice>
        <option value="">None</option><option value="photo" selected>Photo</option><option value="video">Video</option>
      </select></div>
      <div data-type-fields="photo">${FIELD('src', '/a.jpg')}${FIELD('alt', 'A')}</div>
      <template data-type="photo"></template>
      <template data-type="video"><p>Upright only</p>${FIELD('src')}${FIELD('title')}</template>
    </div>
    <select id="other"><option>x</option></select>`
})

function choose(type: string): void {
  const choice = document.querySelector('[data-type-choice]') as HTMLSelectElement
  choice.value = type
  choice.dispatchEvent(new Event('change', { bubbles: true }))
}

const inputs = () => [...document.querySelectorAll<HTMLInputElement>('[data-type-fields] input')]
const shown = () => inputs().map(({ name, value }) => [name, value])

describe('cambiare il tipo di un campo', () => {
  it('mostra i campi del tipo scelto al posto di quelli di prima, che non si inviano', () => {
    choose('video')
    expect(shown()).toEqual([
      ['content.cover.src', ''],
      ['content.cover.title', ''],
    ])
    expect(document.querySelector('[data-type-fields] p')?.textContent).toBe('Upright only')
    expect(document.querySelectorAll('input')).toHaveLength(2)
    choose('')
    expect(shown()).toEqual([])
  })

  it('tornare a un tipo ritrova quanto scritto', () => {
    const [, alt] = inputs()
    if (alt) alt.value = 'Written'
    choose('video')
    choose('')
    choose('photo')
    expect(shown()).toEqual([
      ['content.cover.src', '/a.jpg'],
      ['content.cover.alt', 'Written'],
    ])
    expect(inputs()[1]).toBe(alt)
  })

  it('un tipo senza modello non ha campi, e un altro menu non fa niente', () => {
    choose('gone')
    expect(shown()).toEqual([])
    document.querySelector('#other')?.dispatchEvent(new Event('change', { bubbles: true }))
    document.querySelector('[data-type-fields]')?.remove()
    choose('photo')
    onChange(new Event('change'))
    expect(document.querySelectorAll('input')).toHaveLength(0)
  })
})

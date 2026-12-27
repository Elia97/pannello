// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { controlOf, fieldLabel, placeMark } from './canvas-marks.ts'

beforeEach(() => {
  document.body.innerHTML = `
    <form>
      <label for="content-title">Title (facoltativo)</label><input id="content-title" name="content.title" />
      <fieldset class="panel-group" data-list="content.items"><legend>Items</legend>
        <ol>
          <li data-item></li>
          <li data-item><label for="i1">Name</label><input id="i1" name="content.items.1.name" />
            <fieldset class="panel-group"><legend>Link</legend><label for="l1">Text</label><input id="l1" name="content.items.1.link.text" /></fieldset>
          </li>
        </ol>
      </fieldset>
      <fieldset><legend>Photo</legend><input type="hidden" name="content.photo.src" /></fieldset>
      <input name="content.bare" />
    </form>
    <div id="mark" hidden><span></span></div>`
})

const form = () => document.querySelector('form') as HTMLFormElement
const mark = () => document.querySelector('#mark') as HTMLElement

describe('il nome di un campo', () => {
  it('è la sua etichetta, con l’elemento della lista o il gruppo in cui sta', () => {
    const label = (name: string) => fieldLabel(form(), name)
    expect(label('content.title')).toBe('Title')
    expect(label('content.items.1.name')).toBe('Name · elemento 2')
    expect(label('content.items.1.link.text')).toBe('Text · Link')
    expect(label('content.items')).toBe('Items')
    expect(label('content.items.1')).toBe('elemento 2 · Items')
    expect(label('content.photo.src')).toBe('Photo')
    expect([label('content.bare'), label('content.gone')]).toEqual(['', ''])
    expect(controlOf(form(), 'content.gone')).toBeNull()
  })
})

describe('il segno sopra l’anteprima', () => {
  it('sta sull’elemento, alla scala dell’anteprima, e in cima porta il nome sotto', () => {
    const target = document.createElement('p')
    const box = vi.spyOn(target, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 100, 200, 40))
    placeMark(mark(), target, 'Title', 0.5)
    const { left, top, width, height } = mark().style
    expect([left, top, width, height]).toEqual(['5px', '50px', '100px', '20px'])
    expect([mark().hidden, mark().textContent, mark().hasAttribute('data-below')]).toEqual([false, 'Title', false])
    box.mockReturnValue(new DOMRect(0, 10, 200, 40))
    mark().querySelector('span')?.remove()
    placeMark(mark(), target, 'Title', 1)
    expect(mark().hasAttribute('data-below')).toBe(true)
    placeMark(mark(), undefined, '', 1)
    expect(mark().hidden).toBe(true)
  })
})

// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'

const { renumber } = await import('./lists.ts')
await import('./type-switch.ts')

const ITEM = (index: number, kind: string, alt: string) => {
  const name = `content.blocks.${index}.shot`
  const photo = `<input type="hidden" name="${name}.media.src" value="/a.jpg" /><input name="${name}.media.alt" value="${alt}" />`
  const video = `<input name="${name}.media.title" /><input name="${name}.media.alt" />`
  return `
    <li data-item data-title="note shot.media.kind" data-type-name="Picture">
      <details><summary><span data-item-title></span></summary>
        <input name="content.blocks.${index}.note" />
        <div data-union>
          <div><select name="${name}.media.kind" data-type-choice>
            ${['', 'photo', 'video', 'gone'].map((type) => `<option value="${type}" ${type === kind ? 'selected' : ''}>${type}</option>`).join('')}
          </select></div>
          <div data-type-fields="${kind}">${kind === 'photo' ? photo : ''}</div>
          <template data-type="photo" data-title="alt">${kind === 'photo' ? '' : photo}</template>
          <template data-type="video" data-title="title alt">${video}</template>
        </div>
      </details>
      <div data-item-actions><button type="button" data-move="-1"></button><button type="button" data-move="1"></button></div>
    </li>`
}

beforeEach(() => {
  document.body.innerHTML = `
    <fieldset data-list="content.blocks">
      <ol>${ITEM(0, 'photo', 'A dog')}${ITEM(1, '', '')}${ITEM(2, 'gone', '')}</ol>
    </fieldset>`
  renumber(document.querySelector('fieldset') as HTMLElement)
})

const titles = () => [...document.querySelectorAll('[data-item-title]')].map((title) => title.textContent)
const control = (name: string) => document.querySelector(`[name="content.blocks.${name}"]`) as HTMLInputElement

function write(name: string, value: string): void {
  control(name).value = value
  for (const type of ['input', 'change']) control(name).dispatchEvent(new Event(type, { bubbles: true }))
}

describe('in testa a un blocco, il testo che sta dentro', () => {
  it('è quello del tipo scelto, e senza un tipo o con uno che non c’è più non c’è', () => {
    expect(titles()).toEqual(['1 · Picture · A dog', '2 · Picture', '3 · Picture'])
  })

  it('segue mentre si scrive, e il campo diretto viene prima', () => {
    write('0.shot.media.alt', ' A cat ')
    expect(titles()[0]).toBe('1 · Picture · A cat')
    write('0.note', 'Note')
    expect(titles()[0]).toBe('1 · Picture · Note')
    write('0.note', '')
    write('0.shot.media.alt', '')
    expect(titles()[0]).toBe('1 · Picture')
  })

  it('resta suo dopo uno spostamento', () => {
    document.querySelector<HTMLElement>('[data-move="1"]')?.click()
    expect(titles()).toEqual(['1 · Picture', '2 · Picture · A dog', '3 · Picture'])
    write('1.shot.media.alt', 'A cat')
    expect(titles()[1]).toBe('2 · Picture · A cat')
  })

  it('cambia con il tipo, e tornando a quello di prima si ritrova', () => {
    write('0.shot.media.kind', 'video')
    expect(titles()[0]).toBe('1 · Picture')
    write('0.shot.media.alt', 'Alt')
    write('0.shot.media.title', 'Title')
    expect(titles()[0]).toBe('1 · Picture · Title')
    write('0.shot.media.kind', '')
    expect(titles()[0]).toBe('1 · Picture')
    write('0.shot.media.kind', 'photo')
    expect(titles()[0]).toBe('1 · Picture · A dog')
  })
})

// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'

import { find, frame, inside, part, pointAt, screen, setUpCanvas, start, title, view } from '../test/canvas-page.ts'

setUpCanvas()

describe('dal canvas al modulo, e ritorno', () => {
  it('il clic apre l’elemento, torna al modulo e mette a fuoco il campo', async () => {
    await start()
    find<HTMLInputElement>('[value="preview"]').checked = true
    expect(pointAt(inside().querySelector('p'), 'click', inside().querySelector('a'))).toBe(false)
    expect(document.activeElement).toBe(find('#b0'))
    expect([find<HTMLDetailsElement>('details').open, find<HTMLInputElement>('[value="form"]').checked]).toEqual([
      true,
      true,
    ])
  })

  it('un link non porta via dalla pagina, il resto del sito risponde, un campo sparito non fa niente', async () => {
    await start()
    expect(pointAt(null, 'click', inside().querySelector('a'))).toBe(false)
    expect(pointAt(null, 'click', inside().querySelector('h1'))).toBe(true)
    expect(pointAt(null, 'submit', inside().querySelector('h1'))).toBe(false)
    title().remove()
    pointAt(inside().querySelector('h1'), 'click')
    expect(document.activeElement).toBe(document.body)
  })

  it('il passaggio del mouse segna il campo con il suo nome, finché resta sopra', async () => {
    await start()
    pointAt(inside().querySelector('p'), 'mousemove')
    expect([part('hover').hidden, part('hover').textContent, inside().body.style.cursor]).toEqual([
      false,
      'Button · elemento 1',
      'pointer',
    ])
    inside().dispatchEvent(new Event('scroll'))
    inside().documentElement.dispatchEvent(new MouseEvent('mouseleave'))
    expect([part('hover').hidden, inside().body.style.cursor]).toEqual([true, ''])
  })

  it('il campo a fuoco si segna nel canvas, anche se lo era già all’apertura', async () => {
    title().focus()
    await start()
    expect([part('focus').hidden, part('focus').textContent]).toEqual([false, 'Title'])
    expect(inside().querySelector('h1')?.scrollIntoView).toHaveBeenCalled()
    find('#b0').dispatchEvent(new Event('focusin', { bubbles: true }))
    expect(part('focus').textContent).toBe('Button · elemento 1')
  })
})

describe('le larghezze e le schede', () => {
  const choose = (value: string) => {
    const chosen = find<HTMLInputElement>(`[value="${value}"]`)
    for (const radio of document.querySelectorAll<HTMLInputElement>(`[name="${chosen.name}"]`))
      radio.checked = radio === chosen
    chosen.dispatchEvent(new Event('change', { bubbles: true }))
  }

  it('il telefono è a grandezza vera, e un palco nascosto non si misura', async () => {
    await start()
    choose('phone')
    expect([frame().style.width, part('caption').textContent]).toEqual([
      '390px',
      'Homepage › Hero — la sezione com’è sul telefono',
    ])
    Object.defineProperty(part('stage'), 'clientWidth', { value: 0 })
    choose('computer')
    screen.resized()
    expect(frame().style.width).toBe('390px')
  })

  it('nelle schede l’anteprima è larga quanto lo schermo, e il modulo riparte dal campo di prima', async () => {
    screen.wide = false
    title().focus()
    await start()
    expect(frame().style.width).toBe('640px')
    expect(part('focus').textContent).toBe('Title — tocca per modificare')
    const scrolled = vi.spyOn(title(), 'scrollIntoView').mockImplementation(() => undefined)
    choose('preview')
    expect(scrolled).not.toHaveBeenCalled()
    choose('form')
    expect(scrolled).toHaveBeenCalled()
  })

  it('un campo rifiutato dal browser riporta al modulo', async () => {
    await start()
    find<HTMLInputElement>('[value="preview"]').checked = true
    title().dispatchEvent(new Event('invalid'))
    expect(find<HTMLInputElement>('[value="form"]').checked).toBe(true)
  })
})

describe('l’avvio della pagina', () => {
  it('parte da solo quando la pagina ha il canvas', async () => {
    vi.resetModules()
    await import('./canvas.ts')
    await vi.waitFor(() => expect(view().dataset.state).toBe('ready'))
  })
})

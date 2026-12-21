// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'

import { DEVICES, deviceOf, fitFrame } from './canvas-stage.ts'

function render(contentHeight: number) {
  document.body.innerHTML = '<div><iframe></iframe></div><section></section>'
  const [frame, box, root] = [
    document.querySelector('iframe') as HTMLIFrameElement,
    document.querySelector('div') as HTMLElement,
    document.querySelector('section') as HTMLElement,
  ]
  const scrollTo = vi.fn()
  Object.defineProperty(frame, 'contentWindow', { value: { scrollX: 0, scrollY: 120, scrollTo } })
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, contentHeight))
  return { frame, box, root, scrollTo }
}

describe('il palco', () => {
  it('rimpicciolisce il computer per stare nella larghezza, e il riquadro è alto quanto la sezione', () => {
    const { frame, box, root, scrollTo } = render(700)
    const scale = fitFrame(frame, root, DEVICES.computer, { width: 640, height: 800 })
    expect(scale).toBe(0.5)
    expect([frame.style.width, frame.style.height, frame.style.transform]).toEqual(['1280px', '700px', 'scale(0.5)'])
    expect([box.style.width, box.style.height]).toEqual(['640px', '350px'])
    expect(scrollTo).toHaveBeenCalledWith({ left: 0, top: 120 })
  })

  it('una sezione più alta del palco scorre, e un telefono non si ingrandisce', () => {
    const { frame, root } = render(3000)
    expect(fitFrame(frame, root, DEVICES.phone, { width: 640, height: 600 })).toBe(1)
    expect(frame.style.height).toBe('600px')
  })

  it('prima che la pagina arrivi prende l’altezza del dispositivo, anche fuori da un riquadro', () => {
    const frame = document.createElement('iframe')
    fitFrame(frame, undefined, DEVICES.tablet, { width: 768, height: 2000 })
    expect(frame.style.height).toBe('1024px')
  })

  it('una larghezza sconosciuta è il computer', () => {
    expect([deviceOf('phone'), deviceOf('tablet'), deviceOf('watch'), deviceOf(undefined)]).toEqual([
      'phone',
      'tablet',
      'computer',
      'computer',
    ])
  })
})

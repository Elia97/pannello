// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'

import { announce, showNotice } from './status.ts'

beforeEach(() => {
  document.body.innerHTML = `
    <div data-panel-status><p>Salvato.</p></div>
    <p data-panel-live></p>
    <template data-panel-notice="upload"><p class="notice">Aspetta</p></template>`
})

const status = () => document.querySelector('[data-panel-status]')?.textContent

describe('gli avvisi nella pagina', () => {
  it('un messaggio per chi non vede non tocca l’esito in cima', () => {
    announce('Elemento tolto.')
    expect(document.querySelector('[data-panel-live]')?.textContent).toBe('Elemento tolto.')
    expect(status()).toBe('Salvato.')
  })

  it('un riquadro prende il posto dell’esito, e uno che non c’è lo lascia', () => {
    showNotice('nope')
    expect(status()).toBe('Salvato.')
    showNotice('upload')
    showNotice('upload')
    expect(status()).toBe('Aspetta')
  })

  it('senza le regioni della pagina non fa niente', () => {
    document.body.innerHTML = ''
    announce('x')
    showNotice('upload')
    expect(document.body.textContent).toBe('')
  })
})

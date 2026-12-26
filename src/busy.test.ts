// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'

const { onPageShow } = await import('./busy.ts')

function render() {
  document.body.innerHTML = `
    <div data-panel-status></div>
    <p data-panel-live></p>
    <template data-panel-notice="upload"><p>Aspetta</p></template>
    <button type="submit" form="panel-form" id="top">Salva le modifiche</button>
    <form id="panel-form" data-panel-busy="save">
      <input type="file" data-upload-file />
      <button type="submit">Salva le modifiche</button>
    </form>
    <form data-panel-busy="publish"><button type="submit"><svg></svg><span data-panel-label>Pubblica</span></button></form>
    <form class="other"><button type="submit">Esci</button></form>`
}

const form = (selector: string) => document.querySelector(selector) as HTMLFormElement
const button = (selector: string) => form(selector).querySelector('button') as HTMLButtonElement
const status = () => document.querySelector('[data-panel-status]') as HTMLElement
const live = () => document.querySelector('[data-panel-live]') as HTMLElement

function submit(selector: string, submitter?: Element): SubmitEvent {
  const event = new Event('submit', { bubbles: true, cancelable: true }) as SubmitEvent
  if (submitter) Object.defineProperty(event, 'submitter', { value: submitter })
  form(selector).dispatchEvent(event)
  return event
}

beforeEach(() => render())

describe('l’attesa su Salva e Pubblica', () => {
  it('Salva mette in attesa il suo pulsante, ferma anche Pubblica e lo annuncia', () => {
    const event = submit('[data-panel-busy="save"]')
    expect(event.defaultPrevented).toBe(false)
    expect(form('[data-panel-busy="save"]').getAttribute('aria-busy')).toBe('true')
    expect(button('[data-panel-busy="save"]')).toMatchObject({ disabled: true, textContent: 'Salvataggio in corso…' })
    expect(button('[data-panel-busy="publish"]')).toMatchObject({ disabled: true, textContent: 'Pubblica' })
    expect(live().textContent).toBe('Salvataggio in corso…')
  })

  it('un secondo invio mentre il primo è in corso non parte', () => {
    submit('[data-panel-busy="publish"]')
    expect(button('[data-panel-busy="publish"]').textContent).toBe('Pubblicazione in corso…')
    expect(button('[data-panel-busy="publish"]').querySelector('svg')).not.toBeNull()
    expect(submit('[data-panel-busy="save"]').defaultPrevented).toBe(true)
    expect(button('[data-panel-busy="save"]').textContent).toBe('Salva le modifiche')
  })

  it('il Salva in cima, fuori dal modulo, mette in attesa sé stesso e spegne quello in fondo', () => {
    const top = document.querySelector('#top') as HTMLButtonElement
    submit('[data-panel-busy="save"]', top)
    expect(top).toMatchObject({ disabled: true, textContent: 'Salvataggio in corso…' })
    expect(button('[data-panel-busy="save"]')).toMatchObject({ disabled: true, textContent: 'Salva le modifiche' })
    onPageShow({ persisted: true } as PageTransitionEvent)
    expect(top).toMatchObject({ disabled: false, textContent: 'Salva le modifiche' })
  })

  it('gli altri moduli non cambiano', () => {
    expect(submit('.other').defaultPrevented).toBe(false)
    expect(button('.other').disabled).toBe(false)
    const outside = new Event('submit', { bubbles: true, cancelable: true }) as SubmitEvent
    document.body.dispatchEvent(outside)
    expect(outside.defaultPrevented).toBe(false)
  })

  it('tornando indietro dalla cache del browser i pulsanti si riattivano', () => {
    submit('[data-panel-busy="save"]')
    onPageShow({ persisted: false } as PageTransitionEvent)
    expect(button('[data-panel-busy="save"]').disabled).toBe(true)
    onPageShow({ persisted: true } as PageTransitionEvent)
    expect(form('[data-panel-busy="save"]').hasAttribute('aria-busy')).toBe(false)
    expect(button('[data-panel-busy="save"]')).toMatchObject({ disabled: false, textContent: 'Salva le modifiche' })
    expect(button('[data-panel-busy="publish"]')).toMatchObject({ disabled: false, textContent: 'Pubblica' })
  })

  it('l’icona del pulsante resta, al ritorno dalla cache come durante l’attesa', () => {
    submit('[data-panel-busy="publish"]')
    onPageShow({ persisted: true } as PageTransitionEvent)
    expect(button('[data-panel-busy="publish"]').querySelector('svg')).not.toBeNull()
    expect(button('[data-panel-busy="publish"]').textContent).toBe('Pubblica')
  })
})

describe('Salva e le foto in caricamento', () => {
  it('Salva aspetta la fine del caricamento di una foto', () => {
    ;(form('[data-panel-busy="save"]').querySelector('[data-upload-file]') as HTMLInputElement).disabled = true
    expect(submit('[data-panel-busy="save"]').defaultPrevented).toBe(true)
    expect(form('[data-panel-busy="save"]').hasAttribute('aria-busy')).toBe(false)
    expect(status().textContent).toBe('Aspetta')
  })

  it('aspetta anche una foto del corpo, che si carica fuori dal modulo, e Pubblica no', () => {
    document.body.insertAdjacentHTML('beforeend', '<dialog><input type="file" data-upload-file disabled /></dialog>')
    expect(submit('[data-panel-busy="save"]').defaultPrevented).toBe(true)
    expect(status().textContent).toBe('Aspetta')
    expect(submit('[data-panel-busy="publish"]').defaultPrevented).toBe(false)
  })
})

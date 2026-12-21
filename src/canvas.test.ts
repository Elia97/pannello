// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'

import {
  answer,
  inside,
  open,
  part,
  screen,
  serve,
  setUpCanvas,
  start,
  submitted,
  title,
  view,
  write,
} from '../test/canvas-page.ts'

setUpCanvas()

describe('la prima versione', () => {
  it('manda i valori del modulo, poi apre la pagina nell’iframe e dice la scala', async () => {
    await start()
    expect(String(answer.mock.calls[0]?.[1]?.body)).toBe('content.title=One&content.buttons.0.label=Go')
    expect(submitted).toHaveBeenCalledWith('panel-canvas', '/pannello/anteprima', 'One')
    expect([view().dataset.state, view().dataset.shown, part('status').textContent]).toEqual([
      'ready',
      '',
      'Aggiornata',
    ])
    expect(part('caption').textContent).toBe('Homepage › Hero — la sezione com’è sul computer, al 50%')
    expect(inside().querySelector('h1')?.textContent).toBe('One')
  })

  it('se il browser vieta l’iframe lo dice, e la modifica dopo riprova', async () => {
    screen.blocked = true
    await start()
    expect([view().dataset.state, view().dataset.shown]).toEqual(['failed', undefined])
    screen.blocked = false
    await write('Two', serve('Two'))
    expect(view().dataset.state).toBe('ready')
  })

  it('con un valore non valido aspetta, senza ancora una versione da mostrare', async () => {
    answer.mockResolvedValueOnce(Response.json({ 'content.title': 'Campo obbligatorio.' }, { status: 422 }))
    await start()
    expect(submitted).not.toHaveBeenCalled()
    expect(part('detail').textContent).toBe('«Title»: campo obbligatorio. L’anteprima compare appena lo sistemi.')
  })
})

describe('mentre si scrive', () => {
  it('cambia il testo sul posto, senza ricaricare l’iframe', async () => {
    await start()
    const heading = inside().querySelector('h1')
    const loaded = vi.fn()
    inside().addEventListener('astro:page-load', loaded)
    await write('Two', serve('Two'))
    expect([inside().querySelector('h1') === heading, heading?.textContent]).toEqual([true, 'Two'])
    expect([submitted.mock.calls.length, loaded.mock.calls.length]).toEqual([1, 0])
  })

  it('un elemento nuovo sveglia gli script del sito', async () => {
    await start()
    const loaded = vi.fn()
    inside().addEventListener('astro:page-load', loaded)
    await write('Two', serve('Two', 'Go', '<ul></ul>'))
    expect(loaded).toHaveBeenCalledOnce()
  })

  it('un campo non valido tiene l’ultima versione buona, e lo segna', async () => {
    await start()
    await write('', Response.json({ 'content.title': 'Campo obbligatorio.' }, { status: 422 }))
    expect([view().dataset.state, part('status').textContent]).toEqual(['waiting', 'Aspetta i campi segnati'])
    expect(part('detail').textContent).toContain('Qui sotto c’è l’ultima versione buona')
    expect([part('focus').hidden, part('focus').textContent]).toEqual([false, 'Title'])
    expect(inside().querySelector('h1')?.textContent).toBe('One')
  })

  it.each([
    ['una pagina rotta a metà', () => new Response('<div data-panel-canvas></div>')],
    ['una risposta di errore', () => new Response('no', { status: 500 })],
  ])('%s si dice, e il modulo resta com’è', async (_name, response) => {
    await start()
    await write('Two', response())
    expect([view().dataset.state, title().value]).toEqual(['failed', 'Two'])
  })
})

describe('le richieste', () => {
  it('una richiesta superata si annulla, e senza modifiche non ne parte un’altra', async () => {
    const canvas = await start()
    await canvas.update()
    expect(answer).toHaveBeenCalledTimes(1)
    let aborted = false
    answer.mockImplementationOnce(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            aborted = true
            reject(new Error('aborted'))
          })
        }),
    )
    title().value = 'Two'
    const first = canvas.update()
    answer.mockResolvedValueOnce(new Response(serve('Three')))
    title().value = 'Three'
    await Promise.all([first, canvas.update()])
    expect([aborted, view().dataset.state, inside().querySelector('h1')?.textContent]).toEqual([true, 'ready', 'Three'])
  })

  it('una modifica durante l’apertura arriva dopo, sulla stessa pagina', async () => {
    const canvas = open()
    await vi.waitFor(() => expect(submitted).toHaveBeenCalled())
    answer.mockResolvedValueOnce(new Response(serve('Two')))
    title().value = 'Two'
    await canvas.update()
    expect([submitted.mock.calls.length, inside().querySelector('h1')?.textContent]).toEqual([1, 'Two'])
  })

  it('una modifica fuori dal modulo non conta', async () => {
    await start()
    vi.useFakeTimers()
    document.body.dispatchEvent(new Event('click', { bubbles: true }))
    vi.advanceTimersByTime(1000)
    vi.useRealTimers()
    expect(answer).toHaveBeenCalledTimes(1)
  })
})

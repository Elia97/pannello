// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'

import { answer, inside, serve, setUpCanvas, start, submitted, title, view } from '../test/canvas-page.ts'

setUpCanvas()

describe('la lingua dell’anteprima', () => {
  it('riapre la pagina nella lingua scelta una volta sola, poi la aggiorna lì', async () => {
    await start()
    const english = document.querySelector<HTMLInputElement>('[value="/pannello/anteprima/en"]') as HTMLInputElement
    answer.mockResolvedValueOnce(new Response(serve('One')))
    english.checked = true
    for (const type of ['input', 'change']) english.dispatchEvent(new Event(type, { bubbles: true }))
    await vi.waitFor(() => expect(view().dataset.state).toBe('ready'))
    expect(answer).toHaveBeenCalledTimes(2)
    expect(answer.mock.calls[1]?.[0]).toBe('/pannello/anteprima/en')
    expect(submitted).toHaveBeenLastCalledWith('panel-canvas', '/pannello/anteprima/en', 'One')

    answer.mockResolvedValueOnce(new Response(serve('Two')))
    title().value = 'Two'
    title().dispatchEvent(new Event('input', { bubbles: true }))
    await vi.waitFor(() => expect(inside().querySelector('h1')?.textContent).toBe('Two'))
    expect([answer.mock.calls[2]?.[0], submitted.mock.calls.length]).toEqual(['/pannello/anteprima/en', 2])
  })
})

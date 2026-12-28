import { describe, expect, it } from 'vitest'

import { messages } from './messages.ts'
import { failureNotice, notice, noticedTitle, outcomeNotice, pageNotice } from './notices.ts'

describe('gli esiti', () => {
  it('la prima frase è il titolo, e il resto la descrizione', () => {
    expect(notice('success', messages.published)).toEqual({
      tone: 'success',
      title: 'Pubblicazione avviata.',
      detail: 'Il sito si aggiorna da solo fra qualche minuto, dopo la verifica.',
    })
    expect(notice('error', messages.invalid)).toMatchObject({ title: messages.invalid, detail: '' })
  })

  it('ogni esito dell’indirizzo ha il suo tono, e uno sconosciuto non si mostra', () => {
    expect(outcomeNotice('saved')).toEqual({ tone: 'success', title: 'Salvato.', detail: '' })
    expect(outcomeNotice('unchanged')?.tone).toBe('info')
    expect(outcomeNotice('signed-out')?.tone).toBe('info')
    expect(outcomeNotice('missing')).toMatchObject({ tone: 'info', title: 'La voce non c’è più.' })
    expect(outcomeNotice('link-sent')?.title).toBe('Il link è in arrivo: controlla la posta.')
    for (const outcome of [null, '', 'nope', 'constructor']) expect(outcomeNotice(outcome)).toBeUndefined()
  })

  it('un rifiuto è un errore, tranne quando non c’è niente da pubblicare', () => {
    expect(failureNotice(messages.stale)).toMatchObject({
      tone: 'error',
      title: 'Il contenuto è cambiato da quando hai aperto la pagina.',
    })
    expect(failureNotice(messages.nothingToPublish).tone).toBe('info')
  })

  it('il rifiuto vince sull’esito, e quello già scritto sul campo non si ripete', () => {
    expect(pageNotice(undefined, undefined, 'saved')?.title).toBe('Salvato.')
    expect(pageNotice(messages.invalid, undefined, 'saved')?.tone).toBe('error')
    expect(pageNotice(messages.entryExists, messages.entryExists, null)).toBeUndefined()
  })

  it('il titolo della scheda comincia con l’avviso, se c’è', () => {
    expect(noticedTitle(outcomeNotice('saved'), 'Hero')).toBe('Salvato. · Hero')
    expect(noticedTitle(undefined, 'Hero')).toBe('Hero')
  })
})

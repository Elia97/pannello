import { describe, expect, it } from 'vitest'

import { accentForeground, accentText, contrast, DEFAULT_ACCENT, initials, panelTheme } from './theme.ts'

describe('il contrasto dell’accento', () => {
  it('misura il rapporto WCAG fra due colori, nei due versi', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 5)
    expect(contrast('#777', '#777777')).toBeCloseTo(1, 5)
  })

  it('sceglie il bianco su un accento scuro e il nero su uno chiaro', () => {
    expect(accentForeground('#9a3412')).toBe('#ffffff')
    expect(accentForeground(DEFAULT_ACCENT)).toBe('#ffffff')
    expect(accentForeground('#fde047')).toBe('#000000')
    expect(accentForeground('#FC0')).toBe('#000000')
  })
})

describe('l’accento come colore del testo', () => {
  it('resta l’accento sullo sfondo chiaro se si legge, altrimenti diventa nero', () => {
    expect(accentText('#9A3412')).toBe('#9a3412')
    expect(accentText('#fde047')).toBe('#000000')
    expect(accentText('#e11d48')).toBe('#e11d48')
    expect(accentText('#f97316')).toBe('#000000')
  })
})

describe('le iniziali del sito', () => {
  it('prende la prima lettera delle prime due parole', () => {
    expect(initials('Elia Zarantonello')).toBe('EZ')
    expect(initials('  studio  rossi  e figli ')).toBe('SR')
    expect(initials('portfolio.it')).toBe('P')
  })
})

describe('panelTheme', () => {
  it('senza opzioni ha l’accento neutro e nessun nome', () => {
    expect(panelTheme({})).toEqual({
      accent: DEFAULT_ACCENT,
      accentForeground: '#ffffff',
      accentText: DEFAULT_ACCENT,
      logo: null,
      name: null,
      initials: null,
    })
  })

  it('porta l’accento, il logo e il nome del sito', () => {
    expect(panelTheme({ accent: '#FDE047', logo: '/logo.svg', name: 'Elia Zarantonello' })).toEqual({
      accent: '#fde047',
      accentForeground: '#000000',
      accentText: '#000000',
      logo: '/logo.svg',
      name: 'Elia Zarantonello',
      initials: 'EZ',
    })
  })

  it('senza nome usa l’host del sito', () => {
    expect(panelTheme({}, 'https://www.portfolio.example/')).toMatchObject({ name: 'portfolio.example', initials: 'P' })
    expect(panelTheme({ name: '  ' }, 'https://site.example')).toMatchObject({ name: 'site.example' })
  })

  it('rifiuta un accento che non è esadecimale', () => {
    for (const accent of ['red', '#12345', 'rgb(0 0 0)', '9a3412']) {
      expect(() => panelTheme({ accent })).toThrow(`l'accento «${accent}» non è un colore esadecimale`)
    }
  })
})

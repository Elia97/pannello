import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import {
  accentForeground,
  accentRing,
  accentSoft,
  accentText,
  contrast,
  DEFAULT_ACCENT,
  initials,
  MUTED,
  panelTheme,
} from './theme.ts'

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
  it('resta l’accento sul suo fondo tenue se si legge, altrimenti diventa nero', () => {
    expect(accentText('#9A3412')).toBe('#9a3412')
    expect(accentText('#fde047')).toBe('#000000')
    expect(contrast('#e11d48', '#ffffff')).toBeGreaterThan(4.5)
    expect(accentText('#e11d48')).toBe('#000000')
    expect(accentText('#f97316')).toBe('#000000')
  })
})

describe('il fondo tenue e il focus', () => {
  it('il focus si misura sul grigio che la pagina usa davvero', () => {
    const layout = readFileSync(new URL('./panel-layout.astro', import.meta.url), 'utf8')
    expect(layout).toContain(`--panel-muted: ${MUTED};`)
  })

  it('il fondo tenue è un decimo dell’accento sul bianco', () => {
    expect(accentSoft('#9a3412')).toBe('#f5ebe7')
    expect(accentSoft('#000')).toBe('#e6e6e6')
    expect(accentSoft('#ffffff')).toBe('#ffffff')
  })

  it('il contorno del focus è l’accento finché si vede, altrimenti il nero', () => {
    expect(accentRing('#9A3412')).toBe('#9a3412')
    expect(accentRing('#000000')).toBe('#000000')
    expect(accentRing('#fde047')).toBe('#000000')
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
      accentSoft: '#e8e8e8',
      accentRing: DEFAULT_ACCENT,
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
      accentSoft: '#fffced',
      accentRing: '#000000',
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

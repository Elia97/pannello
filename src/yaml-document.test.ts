import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parse, parseDocument } from 'yaml'

import { rewriteYaml } from './yaml-document.ts'

const hero = readFileSync('test/fixtures/hero.yml', 'utf8')

const commented = `# Main section of the homepage
section: hero
eyebrow: Eyebrow # above the title
title: "Quoted title"

# The buttons, two at most
buttons:
  - label: First   # the main one
    url: /contact
  - label: Second
    url: '#services'
`

describe('rewriteYaml', () => {
  it('lascia il file identico byte per byte quando i valori non cambiano', () => {
    for (const source of [hero, commented]) {
      expect(rewriteYaml(source, parse(source))).toBe(source)
    }
  })

  it('il solo giro di parse e toString della libreria non conserva né i commenti in coda né le righe lunghe', () => {
    expect(parseDocument(commented).toString()).not.toBe(commented)
    expect(parseDocument(hero).toString()).not.toBe(hero)
  })
})

describe('rewriteYaml su un valore', () => {
  it('cambia soltanto la riga del valore modificato, commenti e virgolette compresi', () => {
    const next = parse(commented)
    next.title = 'New title'
    const out = rewriteYaml(commented, next)
    const changed = out.split('\n').filter((line, index) => line !== commented.split('\n')[index])
    expect(changed).toEqual(['title: "New title"'])
  })

  it('cambia un valore con un commento in coda senza ripetere il commento', () => {
    const next = { ...parse(commented), eyebrow: 'Kicker' }
    const out = rewriteYaml(commented, next)
    const changed = out.split('\n').filter((line, index) => line !== commented.split('\n')[index])
    expect(changed).toEqual(['eyebrow: Kicker # above the title'])
  })

  it('riscrive il documento quando un valore cambiato va su più righe', () => {
    const next = parse(commented)
    next.title = 'A title\nwith a line break'
    expect(parse(rewriteYaml(commented, next)).title).toBe('A title\nwith a line break')
  })

  it('riscrive il documento quando cambia un blocco su più righe', () => {
    const next = parse(hero)
    next.subtitle = 'A shorter subtitle.'
    const out = rewriteYaml(hero, next)
    expect(parse(out)).toEqual(next)
    expect(out).toContain('title: Main homepage title')
  })
})

describe('rewriteYaml su una lista', () => {
  it('cambiando una lista il resto del file resta com’era, righe lunghe e commenti compresi', () => {
    const next = parse(hero)
    next.buttons.push({ label: 'Secondary action', url: '#more' })
    const out = rewriteYaml(hero, next)
    expect(out.slice(0, out.indexOf('buttons:'))).toBe(hero.slice(0, hero.indexOf('buttons:')))
    expect(parse(out)).toEqual(next)

    const edited = parse(commented)
    edited.title = 'New title'
    edited.buttons[0].label = 'Changed'
    edited.buttons.push({ label: 'Third', url: '/about' })
    const rewritten = rewriteYaml(commented, edited)
    expect(rewritten).toContain('title: "New title"')
    expect(rewritten).toContain('eyebrow: Eyebrow # above the title')
    expect(rewritten.match(/# The buttons, two at most/g)).toHaveLength(1)
    expect(parse(rewritten)).toEqual(edited)
  })

  it('aggiunge, toglie e riordina gli elementi di una lista', () => {
    const next = parse(commented)
    next.buttons = [next.buttons[1], { label: 'Third', url: '/about' }]
    const out = parse(rewriteYaml(commented, next))
    expect(out.buttons).toEqual([
      { label: 'Second', url: '#services' },
      { label: 'Third', url: '/about' },
    ])
  })

  it('togliendo il primo elemento il secondo tiene il suo stile, senza ereditare le virgolette', () => {
    const next = parse(commented)
    next.buttons = [next.buttons[1]]
    expect(rewriteYaml(commented, next)).toContain("url: '#services'")
    const back = parse(hero)
    expect(
      rewriteYaml(rewriteYaml(hero, { ...back, buttons: [{ label: 'New', url: '#a' }, ...back.buttons] }), back),
    ).toBe(hero)
  })
})

describe('rewriteYaml su chiavi e forme', () => {
  it('toglie una chiave facoltativa svuotata e non aggiunge una lista vuota', () => {
    const next = parse(commented)
    delete next.eyebrow
    const without = parse(hero)
    delete without.buttons
    expect(parse(rewriteYaml(commented, next))).not.toHaveProperty('eyebrow')
    expect(rewriteYaml(hero.replace(/buttons:[\s\S]*$/, ''), { ...without, buttons: [] })).not.toContain('buttons')
  })

  it('aggiunge una chiave nuova e sostituisce un valore che cambia forma', () => {
    const next = { ...parse(hero), align: 'center', eyebrow: { text: 'Nested' } }
    expect(parse(rewriteYaml(hero, next))).toEqual(next)
  })

  it('dà un valore a una chiave vuota senza attaccarlo ai due punti', () => {
    const out = rewriteYaml('section: hero\neyebrow:\ntitle: T\n', { section: 'hero', eyebrow: 'New', title: 'T' })
    expect(parse(out)).toEqual({ section: 'hero', eyebrow: 'New', title: 'T' })
  })

  it('riscrive il documento quando un valore semplice va a capo o cambia forma', () => {
    const multiline = { ...parse(hero), title: 'A title\nwith a line break' }
    expect(parse(rewriteYaml(hero, multiline))).toEqual(multiline)
    const reshaped = { ...parse(hero), eyebrow: { text: 'Nested' } }
    const out = rewriteYaml(hero, reshaped)
    expect(parse(out)).toEqual(reshaped)
    expect(out).toContain(hero.slice(hero.indexOf('subtitle:')))
  })

  it('rifiuta un file che non è una mappa', () => {
    expect(() => rewriteYaml('- a\n- b\n', {})).toThrow('a content file must hold a YAML mapping')
  })
})

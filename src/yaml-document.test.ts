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

  it('gli elementi cambiati e spostati insieme tengono ciascuno il suo commento', () => {
    const cards = 'cards:\n  - title: One # first\n    text: a\n  - title: Two # second\n    text: b\n'
    const next = [
      { title: 'Two', text: 'c' },
      { title: 'One', text: 'd' },
    ]
    expect(rewriteYaml(cards, { cards: next })).toBe(
      'cards:\n  - title: Two # second\n    text: c\n  - title: One # first\n    text: d\n',
    )
  })

  it('due elementi che si scambiano i valori restano al loro posto, con i commenti', () => {
    const hours = (first: string, second: string) =>
      `hours:\n  - day: Monday # closed at noon\n    ${first}\n  - day: Tuesday\n    ${second}\n`
    const next = [
      { day: 'Monday', from: 10, to: 19 },
      { day: 'Tuesday', from: 9, to: 18 },
    ]
    const [early, late] = ['from: 9\n    to: 18', 'from: 10\n    to: 19']
    expect(rewriteYaml(hours(early, late), { hours: next })).toBe(hours(late, early))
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

const work = `# Order: the lowest first
title: "A long title in double quotes, which the library would fold because it goes well past eighty columns"
kind: [software]   # in line
summary: >-
  Folded text
  on two lines.

# Only on some works
year: 2026 # the first release
links:
  - label: Site
    url: /site

# The end
order: 1
`
const lineOf = (key: string) => work.split('\n').findIndex((line) => line.startsWith(`${key}:`))
const without = (from: number, count = 1) => work.split('\n').toSpliced(from, count).join('\n')

describe('rewriteYaml su una chiave aggiunta o tolta', () => {
  it('aggiunge in fondo, e il resto resta identico byte per byte', () => {
    const next = { ...parse(work), draft: true, photo: { src: '/a.jpg', alt: 'A' } }
    expect(rewriteYaml(work, next)).toBe(`${work}draft: true\nphoto:\n  src: /a.jpg\n  alt: A\n`)
    expect(rewriteYaml('a: 1', { a: 1, b: 2 })).toBe('a: 1\nb: 2\n')
  })

  it('toglie la riga con il suo commento in coda, o tutto il blocco, e nient’altro', () => {
    const { year, ...noYear } = parse(work)
    expect([year, rewriteYaml(work, noYear)]).toEqual([2026, without(lineOf('year'))])
    const { links, ...noLinks } = parse(work)
    expect([links.length, rewriteYaml(work, noLinks)]).toEqual([1, without(lineOf('links'), 3)])
    const { summary, ...noSummary } = parse(work)
    expect([summary.length > 0, rewriteYaml(work, noSummary)]).toEqual([true, without(lineOf('summary'), 3)])
    expect(rewriteYaml('a: 1\nb: 2', { a: 1 })).toBe('a: 1\n')
  })

  it('aggiunge, toglie e cambia nello stesso salvataggio', () => {
    const { year, ...rest } = parse(work)
    const out = rewriteYaml(work, { ...rest, order: year, draft: true })
    expect(out).toBe(`${without(lineOf('year')).replace('order: 1', 'order: 2026')}draft: true\n`)
  })

  it('dentro un gruppo riscrive soltanto quel gruppo', () => {
    const source = 'kind: [software]   # in line\nmain:\n  label: Go\n  url: /go\norder: 1\n'
    const main = { label: 'Go', note: 'New', tags: [], extra: { text: 'Nested' } }
    expect(rewriteYaml(source, { kind: ['software'], main, order: 1 })).toBe(
      'kind: [software]   # in line\nmain:\n  label: Go\n  note: New\n  tags: []\n  extra:\n    text: Nested\norder: 1\n',
    )
    const reshaped = { kind: ['software'], main: { label: { text: 'Go' }, url: '/go' }, order: 1 }
    expect(parse(rewriteYaml(source, reshaped))).toEqual(reshaped)
  })

  it('dove una riga in più non basta riscrive il documento', () => {
    for (const source of ['{ a: 1, b: 2 }\n', 'a: 1\nb: 2\n...\n']) {
      expect(parse(rewriteYaml(source, { a: 1, b: 2, c: 3 }))).toEqual({ a: 1, b: 2, c: 3 })
      expect(parse(rewriteYaml(source, { b: 2 }))).toEqual({ b: 2 })
    }
    expect(parse(rewriteYaml('a: 1\n', {}))).toEqual({})
  })
})

describe('rewriteYaml su chiavi e forme', () => {
  it('toglie una chiave facoltativa svuotata, e aggiunge anche una lista vuota', () => {
    const next = parse(commented)
    delete next.eyebrow
    expect(parse(rewriteYaml(commented, next))).not.toHaveProperty('eyebrow')
    expect(rewriteYaml('title: T\n', { title: 'T', buttons: [] })).toBe('title: T\nbuttons: []\n')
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

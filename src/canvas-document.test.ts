// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'

import { heroSchema } from '../test/fixtures/sections.ts'
import { canvasRoot, elementOf, FIELD, fieldAt, fieldOf, patchTree, tagFields } from './canvas-document.ts'
import { markFields } from './field-marks.ts'
import { describeObject } from './fields.ts'

const mark = (title: string) => String(markFields(describeObject(heroSchema), { title }).title)

function page(html: string, end = '<template data-panel-canvas-end></template>'): Document {
  return new DOMParser().parseFromString(`<body><div data-panel-canvas>${html}</div>${end}</body>`, 'text/html')
}

const root = (html: string) => canvasRoot(page(html)) as Element

function patch(before: string, after: string, live = root(before)) {
  const added = patchTree(live, root(before), root(after))
  return { live, added }
}

describe('la pagina del canvas', () => {
  it('senza il segno di fine non vale, perché il componente si è rotto a metà', () => {
    expect(canvasRoot(page('<p>x</p>'))).not.toBeNull()
    expect(canvasRoot(page('<p>x</p>', ''))).toBeNull()
    expect(canvasRoot(null)).toBeNull()
  })

  it('i segni diventano un attributo sull’elemento, e spariscono dal testo e dagli attributi', () => {
    const live = root(`<h1 aria-label="${mark('Hi')}">${mark('Hi')}</h1><p>plain</p>`)
    tagFields(live)
    tagFields(live)
    expect(live.innerHTML).toBe(`<h1 aria-label="Hi" ${FIELD}="content.title">Hi</h1><p>plain</p>`)
  })

  it('i blocchi fra i commenti del corpo sono il campo del corpo', () => {
    const live = root('<i>a</i><!--pannello:body--><p>one</p>\n<ul><li>two</li></ul><!--/pannello:body--><b>z</b>')
    tagFields(live)
    expect([...live.querySelectorAll(`[${FIELD}]`)].map((element) => element.tagName)).toEqual(['P', 'UL'])
  })
})

describe('portare una versione nuova nella pagina', () => {
  it('cambia soltanto il testo diverso, e tiene ciò che gli script del sito hanno aggiunto', () => {
    const before = '<section class="a b"><h1>One</h1><p>same</p></section>'
    const live = root(before)
    const [section, title] = [live.querySelector('section'), live.querySelector('h1')]
    section?.classList.add('ready')
    section?.setAttribute('data-ready', '')
    const { added } = patch(before, '<section class="b c"><h1>Two</h1><p>same</p></section>', live)
    expect(added).toBe(false)
    expect(live.querySelector('h1')).toBe(title)
    expect(title?.textContent).toBe('Two')
    expect([...(section?.classList ?? [])].sort()).toEqual(['b', 'c', 'ready'])
    expect(section?.hasAttribute('data-ready')).toBe(true)
  })

  it('aggiunge, cambia e toglie gli attributi', () => {
    const { live } = patch('<a href="/a" title="x">go</a>', '<a href="/b" rel="me">go</a>')
    expect(live.innerHTML).toBe('<a href="/b" rel="me">go</a>')
  })

  it('un elemento in più sostituisce la sua lista, e lo dice', () => {
    const { live, added } = patch('<h1>T</h1><ul><li>1</li></ul>', '<h1>T</h1><ul><li>1</li><li>2</li></ul>')
    expect([live.querySelectorAll('li').length, added]).toEqual([2, true])
  })

  it('un tag diverso si sostituisce, e un testo comparso non è un elemento nuovo', () => {
    expect(patch('<p>x</p>', '<h2>x</h2>').live.innerHTML).toBe('<h2>x</h2>')
    expect(patch('<p></p>', '<p>x</p>')).toMatchObject({ added: false })
  })

  it('dove uno script ha cambiato la struttura riparte dall’HTML del server', () => {
    const live = root('<h1><span>O</span><span>ne</span></h1>')
    expect(patch('<h1>One</h1>', '<h1>Two</h1>', live).live.innerHTML).toBe('<h1>Two</h1>')
  })
})

describe('portare nella pagina un blocco che gli script hanno toccato', () => {
  it('un elemento che uno script ha avvolto in un altro si rifà intero, e solo quando cambia', () => {
    const gallery = (title: string) => `<div class="wide" data-pin><h2>${title}</h2><p>x</p></div>`
    const live = root(`<h1>A</h1>${gallery('One')}`)
    const spacer = live.ownerDocument.createElement('div')
    spacer.className = 'pin-spacer'
    const pinned = live.querySelector('[data-pin]') as Element
    pinned.replaceWith(spacer)
    spacer.append(pinned)
    expect(patch(`<h1>A</h1>${gallery('One')}`, `<h1>B</h1>${gallery('One')}`, live).added).toBe(false)
    expect(live.querySelector('.pin-spacer > [data-pin]')).toBe(pinned)
    expect(patch(`<h1>B</h1>${gallery('One')}`, `<h1>B</h1>${gallery('Two')}`, live).added).toBe(true)
    expect(live.innerHTML).toBe(`<h1>B</h1>${gallery('Two').replace('data-pin', 'data-pin=""')}`)
  })

  it('un blocco spostato al posto di uno diverso si rifà intero, senza ciò che gli script avevano aggiunto', () => {
    const [hero, quote] = ['<section class="hero"><h1>T</h1></section>', '<section class="quote"><p>Q</p></section>']
    const live = root(`${hero}${quote}`)
    live.querySelector('.hero')?.setAttribute('style', 'height: 300vh')
    expect(patch(`${hero}${quote}`, `${quote}${hero}`, live)).toMatchObject({ added: true })
    expect(live.innerHTML).toBe(`${quote}${hero}`)
    const plain = root('<section><h1>T</h1></section>')
    expect(patch('<section><h1>T</h1></section>', quote, plain).live.innerHTML).toBe(quote)
  })

  it('un video con un altro indirizzo si rifà, perché uno script lo ha già portato in src', () => {
    const videos = (first: string, second: string) =>
      `<video class="v" data-cld-src="${first}"></video><video class="v"><source src="${second}"></video>`
    const live = root(videos('/a.mp4', '/b.mp4'))
    for (const video of live.querySelectorAll('video')) video.setAttribute('src', '/a.mp4')
    const [first, second] = live.querySelectorAll('video')
    expect(patch(videos('/a.mp4', '/b.mp4'), videos('/c.mp4', '/b.mp4'), live).added).toBe(true)
    expect(live.querySelector('video')?.outerHTML).toBe('<video class="v" data-cld-src="/c.mp4"></video>')
    expect(live.querySelectorAll('video')[1]).toBe(second)
    patch(videos('/c.mp4', '/b.mp4'), videos('/c.mp4', '/d.mp4'), live)
    expect(live.querySelectorAll('video')[1]).not.toBe(second)
    const labelled = root('<video class="v" src="/a.mp4" aria-label="One"></video>')
    const same = labelled.firstElementChild
    patch(labelled.innerHTML, '<video class="v" src="/a.mp4" aria-label="Two"></video>', labelled)
    expect([labelled.firstElementChild === same, first === live.querySelector('video')]).toEqual([true, false])
  })

  it('un elemento a cui uno script ha cambiato tutte le classi resta lo stesso', () => {
    const live = root('<div class="hidden"><p>One</p></div>')
    const shown = live.firstElementChild
    if (shown) shown.className = 'visible'
    patch('<div class="hidden"><p>One</p></div>', '<div class="hidden"><p>Two</p></div>', live)
    expect(live.innerHTML).toBe('<div class="visible"><p>Two</p></div>')
    expect(live.firstElementChild).toBe(shown)
  })
})

describe('dal punto al campo', () => {
  it('prende il campo sotto il punto, anche con un link sopra, e il primo dei suoi nomi', () => {
    const found = page(`<a href="/x"></a><h1 ${FIELD}="content.title content.kind">T</h1>`)
    const [link, title] = [found.querySelector('a'), found.querySelector('h1')]
    found.elementsFromPoint = () => [link, title] as Element[]
    expect(fieldAt(found, 1, 1)).toBe(title)
    expect(fieldOf(title ?? undefined)).toBe('content.title')
    expect(fieldOf(undefined)).toBeUndefined()
  })

  it('di un campo mostrato più volte prende il primo che si vede', () => {
    const live = root(`<h1 ${FIELD}="content.title">a</h1><h2 ${FIELD}="content.kind content.title">b</h2>`)
    const second = live.querySelector('h2') as Element
    vi.spyOn(second, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 10, 10))
    expect(elementOf(live, 'content.title')).toBe(second)
    expect(elementOf(live, 'content.other')).toBeUndefined()
  })
})

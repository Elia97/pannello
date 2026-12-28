import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const components = readdirSync(import.meta.dirname).filter((name) => name.endsWith('.astro'))
const forms = components.flatMap((name) => {
  const source = readFileSync(new URL(name, import.meta.url), 'utf8')
  return [...source.matchAll(/<form\b[^>]*>/gi)].map(([tag]) => ({ name, tag }))
})
const sent = forms.filter(({ tag }) => !/\bmethod="dialog"/i.test(tag))

describe('i moduli del pannello con il ClientRouter del sito', () => {
  it('trova i moduli nei componenti', () => {
    expect(sent.length).toBeGreaterThanOrEqual(6)
  })

  it.each(sent)('$name lascia l’invio al browser: $tag', ({ tag }) => {
    expect(tag).toMatch(/\sdata-astro-reload(?=[\s>])/)
  })

  it.each(sent)('$name dice dove invia, senza ereditare la query della pagina: $tag', ({ tag }) => {
    expect(tag).toMatch(/\saction=\{/)
  })
})

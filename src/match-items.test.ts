import { describe, expect, it } from 'vitest'

import { matchItems } from './match-items.ts'

const shared = (first: string, second: string) => [...second].filter((letter) => first.includes(letter)).length
const match = (items: string[], next: string[]) =>
  matchItems(
    items,
    next,
    (item, value) => item === value,
    (item, value) => (item.startsWith('!') ? -1 : shared(item, value)),
  ).map(({ item, equal }) => [item, equal])

describe('matchItems', () => {
  it('abbina prima gli elementi uguali, poi ogni altro al più simile che avanza', () => {
    expect(match(['abc', 'xyz', 'k'], ['xya', 'k', 'abz'])).toEqual([
      ['xyz', false],
      ['k', true],
      ['abc', false],
    ])
  })

  it('se niente si è spostato, un elemento cambiato resta al suo posto finché ha qualcosa in comune', () => {
    expect(match(['abc', 'k', 'xyz'], ['ayz', 'k', 'xbc'])).toEqual([
      ['abc', false],
      ['k', true],
      ['xyz', false],
    ])
    expect(match(['abc', 'xyz'], ['xyw', 'abw'])).toEqual([
      ['xyz', false],
      ['abc', false],
    ])
    expect(match(['a', 'a', 'b'], ['ac', 'a', 'b']).map(([, equal]) => equal)).toEqual([false, true, true])
  })

  it('a pari merito tiene l’ordine, e ciò che avanza o si esclude non si abbina', () => {
    expect(match(['a', 'b'], ['c', 'd', 'e'])).toEqual([
      ['a', false],
      ['b', false],
      [undefined, false],
    ])
    expect(match(['!a'], ['a'])).toEqual([[undefined, false]])
  })
})

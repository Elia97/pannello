import { describe, expect, it } from 'vitest'

import { languages, pages } from '../test/fixtures/sections.ts'
import { languageName, submittedForm } from './form-state.ts'

function form(fields: Record<string, string>): FormData {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

const sent = { page: 'homepage', section: 'hero', lang: 'en', sha: 'abc', 'content.section': 'hero' }

describe('submittedForm', () => {
  it('ricostruisce dal modulo inviato la sezione, quanto scritto e gli errori', () => {
    const state = submittedForm(pages, languages, form({ ...sent, 'content.title': '', 'content.eyebrow': 'Kept' }))
    expect(state).toMatchObject({
      target: { page: 'homepage', section: 'hero', lang: 'en', file: 'test/fixtures/en/hero.yml' },
      values: { section: 'hero', eyebrow: 'Kept', title: '', buttons: [] },
      sha: 'abc',
      errors: { 'content.title': 'Campo obbligatorio.' },
    })
  })

  it('un modulo valido, fallito per un’altra ragione, non ha errori sui campi', () => {
    expect(submittedForm(pages, languages, form({ ...sent, 'content.title': 'Title' }))?.errors).toEqual({})
  })

  it('senza una sezione che esiste o senza versione non c’è niente da ricostruire', () => {
    expect(submittedForm(pages, languages, form({ ...sent, section: 'nope' }))).toBeUndefined()
    const { sha: _sha, ...withoutSha } = sent
    expect(submittedForm(pages, languages, form(withoutSha))).toBeUndefined()
  })
})

describe('languageName', () => {
  it('dà il nome italiano della lingua, o il codice se non è una lingua', () => {
    expect(languageName('en')).toBe('inglese')
    expect(languageName('english')).toBe('english')
    expect(languageName('not a code')).toBe('not a code')
  })
})

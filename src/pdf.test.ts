import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { markFields } from './field-marks.ts'
import { describeObject } from './fields.ts'
import { messages } from './messages.ts'
import { pdfSchema } from './pdf.ts'
import { isPanelPdfSrc, isPdf, pdfName } from './pdf-src.ts'
import { validateContent } from './validation.ts'

const CLOUDINARY = 'https://res.cloudinary.com/demo/image/upload/v1/menu_a1b2c3.pdf'

describe('isPanelPdfSrc', () => {
  it('accetta un PDF di Cloudinary e uno del sito', () => {
    for (const value of [CLOUDINARY, '/menu/estate.pdf', '/MENU.PDF', '/menu.pdf?v=2'])
      expect(isPanelPdfSrc(value), value).toBe(true)
  })

  it('rifiuta gli altri file, gli altri host e gli schemi pericolosi', () => {
    for (const value of [
      'https://res.cloudinary.com/demo/image/upload/v1/cat.jpg',
      'https://example.com/menu.pdf',
      '//evil.example/menu.pdf',
      'javascript:alert(1)//.pdf',
      '/menu.html?file=menu.pdf',
      '/.pdf',
      '',
    ])
      expect(isPanelPdfSrc(value), value).toBe(false)
  })
})

describe('pdfName', () => {
  it('è il nome del file, senza la cartella né i caratteri codificati', () => {
    expect(pdfName('/menu/men%C3%B9%20estate.pdf?v=2')).toBe('menù estate.pdf')
    expect(pdfName('/menu/100%.pdf')).toBe('100%.pdf')
    expect(pdfName('')).toBe('')
  })
})

describe('isPdf', () => {
  it('guarda il contenuto, non il nome: la firma sta nei primi 1024 byte', async () => {
    expect(await isPdf(new Blob(['%PDF-1.7\n']))).toBe(true)
    expect(await isPdf(new Blob([' '.repeat(1000), '%PDF-1.4']))).toBe(true)
    expect(await isPdf(new Blob([' '.repeat(1024), '%PDF-1.4']))).toBe(false)
    expect(await isPdf(new Blob(['PK']))).toBe(false)
  })
})

describe('lo schema del PDF', () => {
  const schema = z.strictObject({
    menu: pdfSchema().meta({ label: 'Menu' }),
    list: pdfSchema().optional(),
  })

  it('nel modulo è un campo PDF, con l’etichetta dello schema o la sua', () => {
    expect(describeObject(schema)).toMatchObject([
      { key: 'menu', kind: 'pdf', label: 'Menu', required: true },
      { key: 'list', kind: 'pdf', label: messages.pdfLabel, required: false },
    ])
  })

  it('torna in italiano sul campo: indirizzo che non è un PDF e campo vuoto', () => {
    expect(validateContent(schema, { menu: CLOUDINARY })).toMatchObject({ success: true })
    expect(validateContent(schema, { menu: '/cat.jpg' })).toEqual({
      success: false,
      errors: { 'content.menu': messages.pdfSrc },
    })
    expect(validateContent(schema, { menu: '' })).toMatchObject({ errors: { 'content.menu': messages.required } })
  })

  it('nel canvas l’indirizzo resta com’è', () => {
    expect(markFields(describeObject(schema), { menu: CLOUDINARY })).toEqual({ menu: CLOUDINARY })
  })
})

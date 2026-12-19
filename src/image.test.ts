import { describe, expect, it } from 'vitest'

import { introSchema } from '../test/fixtures/sections.ts'
import { describeObject } from './fields.ts'
import { backgroundSchema, imageSchema } from './image.ts'
import { isPanelImageSrc } from './image-src.ts'
import { messages } from './messages.ts'
import { validateContent } from './validation.ts'

const CLOUDINARY = 'https://res.cloudinary.com/demo/image/upload/v1/sample.jpg'

describe('isPanelImageSrc', () => {
  it('accetta un indirizzo di Cloudinary e un percorso del sito', () => {
    expect(isPanelImageSrc(CLOUDINARY)).toBe(true)
    expect(isPanelImageSrc('/placeholder.jpg')).toBe(true)
  })

  it('rifiuta gli altri host, http, un percorso che esce dal sito e gli schemi pericolosi', () => {
    for (const value of [
      'https://res.cloudinary.com.evil.example/x.jpg',
      'http://res.cloudinary.com/demo/image/upload/x.jpg',
      'https://example.com/x.jpg',
      '//evil.example/x.jpg',
      'javascript:alert(1)',
      'placeholder.jpg',
    ])
      expect(isPanelImageSrc(value), value).toBe(false)
  })
})

describe('lo schema dell’immagine', () => {
  it('vuole l’indirizzo e il testo alternativo, e lo sfondo solo l’indirizzo', () => {
    expect(imageSchema().safeParse({ src: CLOUDINARY, alt: 'A cat' }).success).toBe(true)
    expect(backgroundSchema().safeParse({ src: '/placeholder.jpg' }).success).toBe(true)
    expect(backgroundSchema().safeParse({ src: CLOUDINARY, alt: 'A cat' }).success).toBe(false)
  })

  it('torna in italiano sul campo: indirizzo non valido e testo alternativo vuoto', () => {
    const result = validateContent(imageSchema(), { src: 'https://example.com/x.jpg', alt: '  ' })
    expect(result).toEqual({
      success: false,
      errors: { 'content.src': messages.imageSrc, 'content.alt': messages.required },
    })
  })

  it('nel modulo è un gruppo con il campo immagine e il testo alternativo obbligatorio', () => {
    expect(describeObject(introSchema).find((field) => field.key === 'photo')).toMatchObject({
      kind: 'group',
      label: 'Photo',
      required: false,
      fields: [
        { key: 'src', kind: 'image', label: messages.imageLabel, required: true },
        { key: 'alt', kind: 'text', label: messages.altLabel, hint: messages.altHint, required: true, minLength: 1 },
      ],
    })
  })
})

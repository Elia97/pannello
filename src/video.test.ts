import { z } from 'astro/zod'
import { describe, expect, it } from 'vitest'

import { markFields } from './field-marks.ts'
import { describeObject } from './fields.ts'
import { messages } from './messages.ts'
import { validateContent } from './validation.ts'
import { videoSchema } from './video.ts'
import { isPanelVideoSrc, isVideo } from './video-src.ts'

const CLOUDINARY = 'https://res.cloudinary.com/demo/video/upload/v1712000000/reel_a1b2c3.mp4'

describe('isPanelVideoSrc', () => {
  it('accetta un video di Cloudinary, anche senza versione né estensione', () => {
    for (const value of [CLOUDINARY, 'https://res.cloudinary.com/demo/video/upload/cases/2-alver%C3%A0_mxwwlh'])
      expect(isPanelVideoSrc(value), value).toBe(true)
  })

  it('rifiuta una foto, un percorso del sito, gli altri host e un indirizzo senza file', () => {
    for (const value of [
      'https://res.cloudinary.com/demo/image/upload/v1/cat.jpg',
      'https://res.cloudinary.com/demo/image/upload/cat.jpg?from=/video/upload/reel.mp4',
      'https://res.cloudinary.com/demo/video/upload/',
      'https://res.cloudinary.com.evil.example/demo/video/upload/reel.mp4',
      'http://res.cloudinary.com/demo/video/upload/reel.mp4',
      '/reel.mp4',
      'reel_a1b2c3',
      '',
    ])
      expect(isPanelVideoSrc(value), value).toBe(false)
  })
})

describe('isVideo', () => {
  const size = '\x00\x00\x00\x20'
  const blob = (text: string) => new Blob([Uint8Array.from(text, (char) => char.charCodeAt(0))])

  it('riconosce MP4, MOV e WebM dal contenuto', async () => {
    for (const start of [`${size}ftypisom`, `${size}ftypqt  `, `${size}moov`, `${size}wide`, '\x1a\x45\xdf\xa3\x01'])
      expect(await isVideo(blob(start)), start).toBe(true)
  })

  it('rifiuta testo, PDF, foto e audio, anche quelli che cominciano come un MP4', async () => {
    for (const start of ['ciao', '%PDF-1.7 ftyp', `${size}ftypheic`, `${size}ftypavif`, `${size}ftypM4A `, ''])
      expect(await isVideo(blob(start)), start).toBe(false)
  })
})

describe('lo schema del video', () => {
  const schema = z.strictObject({
    reel: videoSchema().meta({ label: 'Reel' }),
    extra: videoSchema().optional(),
  })

  it('nel modulo è un campo video, con l’etichetta dello schema o la sua', () => {
    expect(describeObject(schema)).toMatchObject([
      { key: 'reel', kind: 'video', label: 'Reel', required: true },
      { key: 'extra', kind: 'video', label: messages.videoLabel, required: false },
    ])
  })

  it('torna in italiano sul campo: indirizzo che non è un video e campo vuoto', () => {
    expect(validateContent(schema, { reel: CLOUDINARY })).toMatchObject({ success: true })
    expect(validateContent(schema, { reel: '/reel.mp4' })).toEqual({
      success: false,
      errors: { 'content.reel': messages.videoSrc },
    })
    expect(validateContent(schema, { reel: '' })).toMatchObject({ errors: { 'content.reel': messages.required } })
  })

  it('nel canvas l’indirizzo resta com’è', () => {
    expect(markFields(describeObject(schema), { reel: CLOUDINARY })).toEqual({ reel: CLOUDINARY })
  })
})

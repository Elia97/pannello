import { describe, expect, it } from 'vitest'

import { readCloudinaryConfig, signUpload, uploadKind } from './cloudinary.ts'

describe('readCloudinaryConfig', () => {
  it('legge chiave, segreto e cloud da CLOUDINARY_URL', () => {
    expect(readCloudinaryConfig({ CLOUDINARY_URL: 'cloudinary://123:s%2Fecret@demo' })).toEqual({
      cloudName: 'demo',
      apiKey: '123',
      apiSecret: 's/ecret',
    })
  })

  it('senza la variabile, o scritta male, il caricamento non è configurato', () => {
    for (const CLOUDINARY_URL of [undefined, '', 'not a url', 'https://123:secret@demo', 'cloudinary://123@demo'])
      expect(readCloudinaryConfig({ CLOUDINARY_URL }), String(CLOUDINARY_URL)).toBeUndefined()
    expect(readCloudinaryConfig()).toBeUndefined()
  })
})

describe('signUpload', () => {
  it('firma formati e istante con SHA-1, come il vettore della documentazione di Cloudinary', () => {
    const signed = signUpload({ cloudName: 'demo', apiKey: '123', apiSecret: 'abcd' }, 'image', 1315060510_000)
    expect(signed).toEqual({
      url: 'https://api.cloudinary.com/v1_1/demo/image/upload',
      fields: {
        allowed_formats: 'jpg,jpeg,png,webp,avif,gif',
        timestamp: '1315060510',
        api_key: '123',
        signature: '0a60954c0c772b40da5e6bf4779c3bd2e26627eb',
      },
    })
  })

  it('per un PDF ammette solo quel formato e firma anche il nome del file', () => {
    const { fields } = signUpload({ cloudName: 'demo', apiKey: '123', apiSecret: 'abcd' }, 'pdf', 1315060510_000)
    expect(fields).toEqual({
      allowed_formats: 'pdf',
      use_filename: 'true',
      timestamp: '1315060510',
      api_key: '123',
      signature: '24b98985828c27ff4ed200e7dcd6cacd02093c1d',
    })
  })

  it('per un video ammette MP4, MOV e WebM, e lo manda fra i video', () => {
    const signed = signUpload({ cloudName: 'demo', apiKey: '123', apiSecret: 'abcd' }, 'video', 1315060510_000)
    expect(signed).toEqual({
      url: 'https://api.cloudinary.com/v1_1/demo/video/upload',
      fields: {
        allowed_formats: 'mp4,mov,webm',
        timestamp: '1315060510',
        api_key: '123',
        signature: '6422dadb1ee4c10f66da7026ee27217b0d4374f4',
      },
    })
  })
})

describe('uploadKind', () => {
  it('conosce PDF e video, e tutto il resto è una foto', () => {
    expect(['pdf', 'video', 'image', 'raw', null].map(uploadKind)).toEqual(['pdf', 'video', 'image', 'image', 'image'])
  })
})

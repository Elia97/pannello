import { isPanelImageSrc } from './image-src.ts'

// Il massimo di un file sul piano gratuito di Cloudinary (cloudinary.com/pricing/compare-plans).
export const PDF_MAX_MEGABYTES = 10

export function pdfName(src: string): string {
  const name = src.split(/[?#]/)[0]?.split('/').at(-1) ?? ''
  try {
    return decodeURIComponent(name)
  } catch {
    return name
  }
}

export function isPanelPdfSrc(value: string): boolean {
  return isPanelImageSrc(value) && /[^/]\.pdf$/i.test(value.split(/[?#]/)[0] ?? '')
}

// Acrobat accetta la firma ovunque nei primi 1024 byte (Adobe, PDF Reference 1.7, appendice H).
export async function isPdf(file: Blob): Promise<boolean> {
  return (await file.slice(0, 1024).text()).includes('%PDF-')
}
